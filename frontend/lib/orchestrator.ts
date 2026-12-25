'use client'

import {
  ACCEPTED_TYPES,
  extensionOf,
  readExif,
  readMediaDimensions,
  readPdfInfo,
  sanitizeFilename,
  scanForC2pa,
  sha256Hex,
  sniffType,
} from './forensics'
import { getAuthorizedHeadersForUrl, resolveSafeBackendUrl } from './backend-url'
import { formatModelScore, newInvestigationId } from './format'
import { investigationStore } from './store'
import { getSupabaseAccessToken, getSupabaseBrowserClient } from './supabase'
import type {
  AgentId,
  AgentRun,
  AnalysisOption,
  Assessment,
  FileMetadata,
  Finding,
  Investigation,
  Modality,
  SourceMatch,
} from './types'

export const AGENTS: { id: AgentId; name: string; description: string }[] = [
  { id: 'metadata', name: 'Metadata Agent', description: 'File identity, SHA-256, timestamps, device & encoding' },
  { id: 'detection', name: 'Detection Agent', description: 'Model-based AI generation & manipulation indicators' },
  { id: 'provenance', name: 'Provenance Agent', description: 'C2PA Content Credentials & signed edit history' },
  { id: 'source', name: 'Source Discovery Agent', description: 'Similar content, earliest appearance, publishers' },
  { id: 'cross', name: 'Cross-Verification Agent', description: 'Compares upload with references & trusted hashes' },
  { id: 'credibility', name: 'Credibility Agent', description: 'Publisher reliability & independent corroboration' },
  { id: 'report', name: 'Report Generation Agent', description: 'Aggregates findings into an evidence-backed report' },
]

export function initialAgents(): AgentRun[] {
  return AGENTS.map((a) => ({
    id: a.id,
    name: a.name,
    status: 'queued',
    activity: 'Waiting for dependencies',
    progress: 0,
    findings: [],
  }))
}

function wants(options: AnalysisOption[], id: AgentId) {
  if (options.includes('full')) return true
  const map: Partial<Record<AgentId, AnalysisOption>> = {
    metadata: 'metadata',
    detection: 'detection',
    provenance: 'provenance',
    source: 'source',
    cross: 'cross',
  }
  if (id === 'metadata' || id === 'report') return true
  if (id === 'credibility') return options.includes('source')
  return options.includes(map[id]!)
}

function patchAgent(invId: string, agentId: AgentId, patch: Partial<AgentRun>) {
  investigationStore.update(invId, (inv) => ({
    ...inv,
    agents: inv.agents.map((a) => (a.id === agentId ? { ...a, ...patch } : a)),
  }))
}

function start(invId: string, id: AgentId, activity: string) {
  patchAgent(invId, id, { status: 'running', activity, progress: 5, startedAt: Date.now() })
}

function complete(invId: string, id: AgentId, findings: Finding[], activity = 'Completed') {
  patchAgent(invId, id, { status: 'completed', activity, progress: 100, findings, finishedAt: Date.now() })
}

function skip(invId: string, id: AgentId, reason: string, findings: Finding[] = []) {
  patchAgent(invId, id, {
    status: 'skipped',
    activity: reason,
    progress: 100,
    findings,
    startedAt: Date.now(),
    finishedAt: Date.now(),
  })
}

export interface ValidatedFile {
  file: File
  detectedType: string
  modality: Modality
  extensionMatches: boolean
}

/** Validates a file by its actual content. Throws a user-facing message on rejection. */
export async function validateFile(file: File, maxBytes: number): Promise<ValidatedFile> {
  if (file.size === 0) throw new Error('The file is empty.')
  if (file.size > maxBytes) throw new Error(`File exceeds the ${Math.round(maxBytes / 1024 / 1024)} MB limit.`)
  const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer())
  const detected = sniffType(head)
  if (!detected || !ACCEPTED_TYPES[detected]) {
    throw new Error('Unsupported or unrecognised file content. Truvion validates the bytes, not just the extension.')
  }
  const ext = extensionOf(file.name)
  return {
    file,
    detectedType: detected,
    modality: ACCEPTED_TYPES[detected].modality,
    extensionMatches: ACCEPTED_TYPES[detected].ext.includes(ext),
  }
}

function createInvestigation(v: ValidatedFile, options: AnalysisOption[], mode: Investigation['mode'], trustedHash?: string): Investigation {
  return {
    id: newInvestigationId(),
    mode,
    filename: sanitizeFilename(v.file.name),
    modality: v.modality,
    mimeType: v.detectedType,
    size: v.file.size,
    createdAt: Date.now(),
    status: 'running',
    options,
    agents: initialAgents(),
    sources: [],
    previewUrl: URL.createObjectURL(v.file),
    trustedHash: trustedHash?.trim().toLowerCase() || undefined,
  }
}

const NOT_CONNECTED =
  'Not configured in local mode. Connect the Truvion backend in Settings to enable Live Analysis.'

/**
 * Local Analysis: runs every agent that can execute honestly in the browser.
 * Agents that need models or search providers are marked "skipped" with the
 * reason — never with invented results.
 */
export async function runLocalInvestigation(v: ValidatedFile, options: AnalysisOption[], trustedHash?: string) {
  const inv = createInvestigation(v, options, 'local', trustedHash)
  investigationStore.upsert(inv)
  void executeLocal(inv.id, v, options)
  return inv.id
}

async function executeLocal(id: string, v: ValidatedFile, options: AnalysisOption[]) {
  try {
    // 1. Metadata agent (also performs content validation) — always runs
    start(id, 'metadata', 'Reading file bytes')
    const buffer = await v.file.arrayBuffer()
    const bytes = new Uint8Array(buffer)
    patchAgent(id, 'metadata', { activity: 'Computing SHA-256 fingerprint', progress: 35 })
    const sha256 = await sha256Hex(buffer)
    patchAgent(id, 'metadata', { activity: 'Extracting media properties', progress: 65 })
    const dims = await readMediaDimensions(v.file, v.modality)
    const exif = v.detectedType === 'image/jpeg' ? readExif(bytes) : {}
    const pdf = v.detectedType === 'application/pdf' ? readPdfInfo(bytes) : {}

    const device = [exif.Make, exif.Model].filter(Boolean).join(' ') || undefined
    const creationTime = exif.DateTimeOriginal ?? exif.DateTime ?? pdf.CreationDate
    const encoding = exif.Software ?? pdf.Producer ?? pdf.Creator ?? ACCEPTED_TYPES[v.detectedType].label

    const inv0 = investigationStore.get(id)!
    const metadata: FileMetadata = {
      filename: inv0.filename,
      declaredMime: v.file.type || 'unknown',
      detectedType: v.detectedType,
      extensionMatchesContent: v.extensionMatches,
      size: v.file.size,
      sha256,
      ...dims,
      lastModified: v.file.lastModified,
      creationTime,
      device,
      encoding,
      c2pa: { status: 'not-checked', detail: 'Provenance agent did not run.' },
      trustedHashMatch: inv0.trustedHash ? inv0.trustedHash === sha256 : null,
    }

    const metaFindings: Finding[] = [
      { label: 'SHA-256', value: sha256, origin: 'real', severity: 'info' },
      {
        label: 'Content type',
        value: `${ACCEPTED_TYPES[v.detectedType].label} (identified from magic bytes)`,
        origin: 'real',
        severity: 'ok',
      },
      v.extensionMatches
        ? { label: 'Extension check', value: 'File extension matches actual content', origin: 'real', severity: 'ok' }
        : {
            label: 'Extension check',
            value: 'File extension does not match the detected content type',
            origin: 'real',
            severity: 'warning',
          },
      device
        ? { label: 'Capture device', value: device, origin: 'real', severity: 'info' }
        : {
            label: 'Capture device',
            value: 'Not present. Missing metadata is common after re-encoding and is not evidence of manipulation.',
            origin: 'real',
            severity: 'info',
          },
    ]
    if (exif.Software) {
      metaFindings.push({
        label: 'Editing software tag',
        value: `"${exif.Software}" recorded in EXIF — the file was processed by software after capture`,
        origin: 'real',
        severity: 'warning',
      })
    }
    if (dims.width) metaFindings.push({ label: 'Dimensions', value: `${dims.width} × ${dims.height}px`, origin: 'real' })
    if (dims.duration) metaFindings.push({ label: 'Duration', value: `${dims.duration.toFixed(2)} s`, origin: 'real' })

    investigationStore.update(id, (inv) => ({ ...inv, metadata }))
    complete(id, 'metadata', metaFindings, 'Metadata extracted')

    // 2. Independent agents run in parallel
    await Promise.all([
      (async () => {
        if (!wants(options, 'detection')) return skip(id, 'detection', 'Not selected for this investigation')
        skip(id, 'detection', NOT_CONNECTED, [
          {
            label: 'Model assessment',
            value: 'No detection model is connected, so no AI-generation likelihood was produced.',
            origin: 'not-configured',
            severity: 'info',
          },
        ])
      })(),
      (async () => {
        if (!wants(options, 'provenance')) return skip(id, 'provenance', 'Not selected for this investigation')
        start(id, 'provenance', 'Scanning for C2PA JUMBF manifest store')
        const c2pa = scanForC2pa(bytes)
        investigationStore.update(id, (inv) => ({ ...inv, metadata: inv.metadata && { ...inv.metadata, c2pa } }))
        complete(id, 'provenance', [
          {
            label: 'C2PA Content Credentials',
            value: c2pa.detail,
            origin: 'real',
            severity: c2pa.status === 'manifest-detected' ? 'ok' : 'info',
          },
        ])
      })(),
      (async () => {
        if (!wants(options, 'source')) return skip(id, 'source', 'Not selected for this investigation')
        skip(id, 'source', NOT_CONNECTED, [
          {
            label: 'Source discovery',
            value: 'No search provider is configured. No matching source discovered.',
            origin: 'not-configured',
          },
        ])
      })(),
    ])

    // 3. Cross verification — trusted hash comparison is real and local
    const current = investigationStore.get(id)!
    if (!wants(options, 'cross')) {
      skip(id, 'cross', 'Not selected for this investigation')
    } else if (current.trustedHash) {
      start(id, 'cross', 'Comparing SHA-256 with trusted reference hash')
      const match = current.trustedHash === sha256
      complete(id, 'cross', [
        {
          label: 'Trusted hash comparison',
          value: match
            ? 'Byte-identical to the supplied trusted reference. This proves file identity, not that the reference itself is authentic.'
            : 'Does not match the supplied trusted reference hash. The file differs from the reference by at least one byte.',
          origin: 'real',
          severity: match ? 'ok' : 'warning',
        },
      ])
    } else {
      skip(id, 'cross', 'No reference sources or trusted hash available to compare against')
    }

    // 4. Credibility depends on discovered sources
    if (wants(options, 'credibility')) skip(id, 'credibility', 'No discovered sources to evaluate')
    else skip(id, 'credibility', 'Not selected for this investigation')

    // 5. Report generation
    start(id, 'report', 'Aggregating agent findings')
    const final = investigationStore.get(id)!
    const assessment = buildLocalAssessment(final)
    investigationStore.update(id, (inv) => ({ ...inv, assessment, status: 'completed' }))
    complete(id, 'report', [{ label: 'Final classification', value: assessment.classification, origin: 'real' }], 'Report ready')
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    investigationStore.update(id, (inv) => ({
      ...inv,
      status: 'failed',
      agents: inv.agents.map((a) =>
        a.status === 'running' || a.status === 'queued' ? { ...a, status: 'failed', error: message, activity: 'Failed' } : a,
      ),
    }))
  }
}

function buildLocalAssessment(inv: Investigation): Assessment {
  const m = inv.metadata!
  const hashMatch = m.trustedHashMatch
  const classification = hashMatch === true ? 'LIKELY AUTHENTIC' : 'INCONCLUSIVE'
  const observations: string[] = []
  if (!m.extensionMatchesContent) observations.push('Extension does not match content type')
  if (!m.device) observations.push('No capture-device metadata')
  return {
    classification,
    summary:
      hashMatch === true
        ? 'The file is byte-identical to the trusted reference you supplied. No model-based detection or source discovery was performed in local mode.'
        : 'Local analysis verified file identity and inspected metadata and embedded credentials. Without a connected detection model or search provider there is not enough evidence to classify authenticity.',
    dimensions: {
      aiLikelihood: {
        label: 'AI manipulation likelihood',
        value: null,
        display: 'Not assessed',
        note: 'No detection model connected.',
        origin: 'not-configured',
      },
      sourceMatch: {
        label: 'Source match confidence',
        value: null,
        display: 'No source discovered',
        note: 'No search provider configured.',
        origin: 'not-configured',
      },
      provenance: {
        label: 'Provenance status',
        value: null,
        display:
          m.c2pa.status === 'manifest-detected'
            ? 'Manifest present (unverified)'
            : m.c2pa.status === 'not-found'
              ? 'No credentials'
              : 'Not checked',
        note: m.c2pa.detail,
        origin: m.c2pa.status === 'not-checked' ? 'not-configured' : 'real',
      },
      metadata: {
        label: 'Metadata observations',
        value: null,
        display: observations.length ? `${observations.length} observation(s)` : 'No inconsistencies found',
        note: observations.join('; ') || 'Content type and extension agree.',
        origin: 'real',
      },
      credibility: {
        label: 'Source credibility',
        value: null,
        display: 'Not assessed',
        note: 'No sources to evaluate.',
        origin: 'not-configured',
      },
    },
    evidence: [
      `SHA-256 fingerprint ${m.sha256.slice(0, 16)}… computed from the uploaded bytes`,
      `Content identified as ${m.detectedType} from magic bytes`,
      ...(hashMatch === true ? ['Hash matches supplied trusted reference'] : []),
      ...(hashMatch === false ? ['Hash differs from supplied trusted reference'] : []),
    ],
    conflicts: hashMatch === false ? ['The file does not match the trusted reference hash provided.'] : [],
    unresolved: [
      'Was this content AI-generated or manipulated? (requires a detection model)',
      'Where did this content first appear? (requires a search provider)',
    ],
    nextSteps: [
      'Connect the Truvion backend in Settings and re-run as Live Analysis.',
      'Request the original file or a trusted hash from the claimed publisher.',
      'Ask the publisher whether Content Credentials (C2PA) are available.',
    ],
    methodology:
      'Each dimension is reported separately. Truvion does not merge unrelated measurements into one probability. Classification is only raised above INCONCLUSIVE when verifiable evidence supports it.',
  }
}

/* ---------------------------- Live (backend) mode --------------------------- */

export interface BackendHealth {
  status: string
  model_loaded: boolean
  ai_detector_loaded?: boolean
  model: string
  ai_detector_model?: string
  dataset: string
  device: string
}

interface BackendAnalyzeResponse {
  success: boolean
  filename: string
  status: 'analysis_complete' | 'no_face_detected' | 'detection_failed'
  message?: string
  sources?: SourceMatch[]
  detection: {
    model: string
    fake_score: number
    interpretation: string
    calibrated_probability: boolean
  } | null
  ai_detection?: {
    model: string
    ai_score: number
    human_score: number
    predicted_label: string
    interpretation: string
    calibrated_probability: boolean
  } | null
  face_analysis: {
    face_detected: boolean
    face_count: number
  }
  forensic_analysis?: {
    metadata?: {
      sha256: string
      format: string | null
      width: number | null
      height: number | null
      mode: string | null
      exif_present: boolean
      camera: { make: string | null; model: string | null }
      timestamps: {
        datetime_original: string | null
        datetime_digitized: string | null
        datetime: string | null
      }
      software: string | null
      gps_present: boolean
      observations: string[]
    } | null
    c2pa?: {
      status: 'not-found' | 'manifest-detected' | 'verified' | 'invalid'
      preliminary_scan_only: boolean
      cryptographic_verification: boolean
      detail: string
    } | null
  }
  agent_assessment: {
    outcome: 'Likely Authentic' | 'Potentially Manipulated' | 'Potentially AI-Generated' | 'Inconclusive'
    summary: string
    confidence_note: string
    evidence: string[]
    limitations: string[]
    unresolved: string[]
    tool_trace: Array<{
      tool: string
      status: 'completed' | 'skipped' | 'failed'
      detail: string
    }>
  }
}

const TOOL_LABELS: Record<string, { id: AgentId; name: string }> = {
  forensic_metadata: { id: 'metadata', name: 'Metadata Agent' },
  c2pa_preliminary_scan: { id: 'provenance', name: 'Provenance Agent' },
  video_frame_extraction: { id: 'metadata', name: 'Video Frame Extractor' },
  deepfake_detection: { id: 'detection', name: 'Face Deepfake Agent' },
  ai_image_detection: { id: 'ai_detection', name: 'AI-Image Detection Agent' },
}

interface BackendVideoResponse {
  success: boolean
  filename: string
  status: 'analysis_complete' | 'no_frames_extracted'
  video_metadata: {
    sha256: string
    fps: number | null
    total_frames: number
    duration_sec: number | null
    width: number | null
    height: number | null
    sample_interval_sec: number
    max_frames: number
  }
  frame_results: Array<{
    frame_index: number
    timestamp_sec: number
    face_detected: boolean
    face_fake_score: number | null
    face_status: 'completed' | 'skipped' | 'failed'
    ai_score: number | null
    ai_status: 'completed' | 'skipped' | 'failed'
  }>
  agent_assessment: BackendAnalyzeResponse['agent_assessment']
}

function mapBackendOutcome(
  outcome: string,
): Assessment['classification'] {
  if (outcome === 'Likely Authentic') return 'LIKELY AUTHENTIC'
  if (outcome === 'Potentially Manipulated' || outcome === 'Potentially AI-Generated') return 'SUSPICIOUS'
  return 'INCONCLUSIVE'
}

function buildDetectorConflicts(
  faceScore: number | null | undefined,
  aiScore: number | null | undefined,
): string[] {
  if (
    faceScore !== null &&
    faceScore !== undefined &&
    aiScore !== null &&
    aiScore !== undefined &&
    faceScore <= 0.3 &&
    aiScore >= 0.75
  ) {
    return [
      'Detector disagreement: face deepfake score is low while full-image AI-generation score is elevated. A low face-manipulation score does not establish authenticity, and the uncorroborated AI-image signal requires further verification.',
    ]
  }
  return []
}

async function getAuthHeaders(apiUrl: string): Promise<Record<string, string>> {
  return getAuthorizedHeadersForUrl(apiUrl, getSupabaseAccessToken)
}

async function handleUnauthorizedResponse(res: Response): Promise<void> {
  if (res.status === 401) {
    const supabase = getSupabaseBrowserClient()
    if (supabase) {
      await supabase.auth.signOut().catch(() => undefined)
    }
    investigationStore.clear()
    throw new Error('Your session has expired or is invalid. Please sign in again.')
  }
}

export async function runLiveInvestigation(
  v: ValidatedFile,
  options: AnalysisOption[],
  apiUrl: string,
  trustedHash?: string,
) {
  if (v.modality !== 'image' && v.modality !== 'video') {
    throw new Error('Live backend currently supports images (JPG, PNG, WEBP, BMP) and videos (MP4, MOV, WEBM) only.')
  }

  const base = resolveSafeBackendUrl(apiUrl)
  const authHeaders = await getAuthHeaders(apiUrl)
  const form = new FormData()
  form.append('file', v.file)
  const endpoint = v.modality === 'video' ? `${base}/api/analyze/video` : `${base}/api/analyze/image`

  let res: Response
  try {
    res = await fetch(endpoint, { method: 'POST', headers: authHeaders, body: form })
  } catch {
    throw new Error('Could not reach the TruVion backend. Verify the FastAPI server is running.')
  }

  await handleUnauthorizedResponse(res)

  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { detail?: unknown; message?: unknown }
    const msg =
      typeof body.detail === 'string'
        ? body.detail
        : typeof body.message === 'string'
          ? body.message
          : `Backend rejected the upload (HTTP ${res.status}).`
    throw new Error(msg)
  }

  if (v.modality === 'video') {
    const data = (await res.json()) as BackendVideoResponse
    return storeLiveVideoInvestigation(v, options, data, trustedHash)
  }

  const data = (await res.json()) as BackendAnalyzeResponse
  const now = Date.now()
  const inv = createInvestigation(v, options, 'live', trustedHash)

  const meta = data.forensic_analysis?.metadata ?? null
  const c2pa = data.forensic_analysis?.c2pa ?? null
  const sha = meta?.sha256 ?? ''
  const normTrusted = trustedHash?.trim().toLowerCase()
  const hashMatch = normTrusted && sha ? normTrusted === sha : null

  const cameraDesc = [meta?.camera?.make, meta?.camera?.model].filter(Boolean).join(' ')
  const fileMetadata: FileMetadata = {
    filename: inv.filename,
    declaredMime: v.file.type || 'unknown',
    detectedType: v.detectedType,
    extensionMatchesContent: v.extensionMatches,
    size: v.file.size,
    sha256: sha,
    width: meta?.width ?? undefined,
    height: meta?.height ?? undefined,
    lastModified: v.file.lastModified || undefined,
    creationTime: meta?.timestamps?.datetime_original ?? meta?.timestamps?.datetime ?? undefined,
    device: cameraDesc || undefined,
    software: meta?.software ?? undefined,
    exifPresent: meta?.exif_present,
    gpsPresent: meta?.gps_present,
    observations: meta?.observations,
    c2pa: c2pa
      ? { status: c2pa.status, detail: c2pa.detail }
      : { status: 'not-checked', detail: 'Preliminary C2PA scan did not complete.' },
    trustedHashMatch: hashMatch,
  }

  const agents: AgentRun[] = data.agent_assessment.tool_trace.map((step) => {
    const mapped = TOOL_LABELS[step.tool] ?? { id: 'report' as AgentId, name: step.tool }
    const findings: Finding[] = []
    if (step.tool === 'forensic_metadata' && meta) {
      findings.push({ label: 'SHA-256', value: meta.sha256, origin: 'real', severity: 'ok' })
      if (meta.width && meta.height) {
        findings.push({ label: 'Dimensions', value: `${meta.width} × ${meta.height}`, origin: 'real', severity: 'info' })
      }
      findings.push({
        label: 'EXIF metadata',
        value: meta.exif_present ? 'Present' : 'Not present (neutral)',
        origin: 'real',
        severity: 'info',
      })
      if (meta.software) {
        findings.push({ label: 'Software tag', value: meta.software, origin: 'real', severity: 'info' })
      }
    } else if (step.tool === 'c2pa_preliminary_scan' && c2pa) {
      findings.push({
        label: 'C2PA preliminary scan',
        value: `${c2pa.status} (cryptographic verification: ${c2pa.cryptographic_verification ? 'yes' : 'not implemented'})`,
        origin: 'real',
        severity: 'info',
      })
    } else if (step.tool === 'deepfake_detection') {
      findings.push({
        label: 'Face detection',
        value: data.face_analysis.face_detected
          ? `Detected ${data.face_analysis.face_count} primary face`
          : 'No detectable face found',
        origin: 'external',
        severity: data.face_analysis.face_detected ? 'ok' : 'warning',
      })
      if (data.detection) {
        findings.push({
          label: 'Raw model score (uncalibrated)',
          value: `${formatModelScore(data.detection.fake_score)} (${data.detection.interpretation})`,
          origin: 'external',
          severity:
            data.detection.fake_score >= 0.7
              ? 'warning'
              : data.detection.fake_score <= 0.3
                ? 'ok'
                : 'info',
        })
      }
    } else if (step.tool === 'ai_image_detection' && data.ai_detection) {
      findings.push({
        label: 'Raw model score (uncalibrated)',
        value: `${formatModelScore(data.ai_detection.ai_score)} (${data.ai_detection.interpretation})`,
        origin: 'external',
        severity:
          data.ai_detection.ai_score >= 0.75
            ? 'warning'
            : data.ai_detection.ai_score <= 0.25
              ? 'ok'
              : 'info',
      })
      findings.push({
        label: 'Raw human-class score (uncalibrated)',
        value: `${formatModelScore(data.ai_detection.human_score)} (label: ${data.ai_detection.predicted_label})`,
        origin: 'external',
        severity: 'info',
      })
    }
    return {
      id: mapped.id,
      name: mapped.name,
      status: step.status,
      activity: step.detail,
      progress: 100,
      findings,
      model:
        step.tool === 'deepfake_detection'
          ? data.detection?.model ?? 'MS-EffGCViT B0'
          : step.tool === 'ai_image_detection'
            ? data.ai_detection?.model ?? 'Ateeqq/ai-vs-human-image-detector'
            : undefined,
      startedAt: now,
      finishedAt: now,
      error: step.status === 'failed' ? step.detail : undefined,
    }
  })

  const detection = data.detection
  const aiDetection = data.ai_detection ?? null
  const aiStep = data.agent_assessment.tool_trace.find((s) => s.tool === 'ai_image_detection')
  const faceStep = data.agent_assessment.tool_trace.find((s) => s.tool === 'deepfake_detection')
  const assessment: Assessment = {
    classification: mapBackendOutcome(data.agent_assessment.outcome),
    backendOutcome: data.agent_assessment.outcome,
    summary: data.agent_assessment.summary,
    confidenceNote: data.agent_assessment.confidence_note,
    dimensions: {
      aiLikelihood: detection
        ? {
            label: 'Face Manipulation Score',
            value: detection.fake_score,
            display: formatModelScore(detection.fake_score),
            note: `Raw model score (uncalibrated) · ${detection.model} (cropped face): ${detection.interpretation}. Higher = stronger face-manipulation signal; lower = stronger real-face signal. Independent signal, not a calibrated probability—do not compare directly with AI-Generation Score.`,
            origin: 'external',
          }
        : {
            label: 'Face Manipulation Score',
            value: null,
            display: faceStep?.status === 'failed' ? 'Failed' : 'Skipped (no face)',
            note: faceStep?.detail ?? data.message ?? 'Face manipulation classification did not run.',
            origin: 'not-configured',
          },
      aiGeneration: aiDetection
        ? {
            label: 'AI-Generation Score',
            value: aiDetection.ai_score,
            display: formatModelScore(aiDetection.ai_score),
            note: `Raw model score (uncalibrated) · ${aiDetection.model} (full image): ${aiDetection.interpretation}. Higher = stronger AI-generation signal; lower = stronger human-image signal. Independent signal, not a calibrated probability—do not compare directly with Face Manipulation Score.`,
            origin: 'external',
          }
        : {
            label: 'AI-Generation Score',
            value: null,
            display: aiStep?.status === 'failed' ? 'Failed' : 'Skipped',
            note: aiStep?.detail ?? 'Full-image AI-generation detection did not run.',
            origin: 'not-configured',
          },
      provenance: {
        label: 'C2PA preliminary scan',
        value: null,
        display: c2pa?.status === 'manifest-detected' ? 'Marker detected (unverified)' : 'No markers found',
        note: c2pa?.detail ?? 'Preliminary C2PA scan did not complete.',
        origin: c2pa ? 'real' : 'not-configured',
      },
      metadata: {
        label: 'Metadata & EXIF',
        value: null,
        display: meta ? (meta.exif_present ? 'EXIF recorded' : 'No EXIF metadata') : 'Unavailable',
        note: meta?.observations?.[0] ?? 'Metadata extraction did not complete.',
        origin: meta ? 'real' : 'not-configured',
      },
    },
    evidence: data.agent_assessment.evidence,
    limitations: data.agent_assessment.limitations,
    conflicts: [
      ...(hashMatch === false ? ['The file does not match the supplied trusted SHA-256 hash.'] : []),
      ...buildDetectorConflicts(detection?.fake_score ?? null, aiDetection?.ai_score ?? null),
    ],
    unresolved: data.agent_assessment.unresolved.filter(
      (item) => !item.toLowerCase().includes('external source discovery'),
    ),
    nextSteps: [
      'Review the model score alongside the provisional threshold and calibration limitations.',
      'Request original Content Credentials (C2PA) or a trusted hash if provenance is required.',
    ],
    methodology:
      'TruVion combines deepfake detection, SHA-256/EXIF metadata extraction, and preliminary C2PA marker scanning through a deterministic evaluator. Unavailable signals are never treated as proof of manipulation.',
  }

  investigationStore.upsert({
    ...inv,
    status: 'completed',
    metadata: fileMetadata,
    agents,
    assessment,
  })
  return inv.id
}

function storeLiveVideoInvestigation(
  v: ValidatedFile,
  options: AnalysisOption[],
  data: BackendVideoResponse,
  trustedHash?: string,
) {
  const now = Date.now()
  const inv = createInvestigation(v, options, 'live', trustedHash)
  const vm = data.video_metadata
  const normTrusted = trustedHash?.trim().toLowerCase()
  const hashMatch = normTrusted && vm.sha256 ? normTrusted === vm.sha256 : null

  const fileMetadata: FileMetadata = {
    filename: inv.filename,
    declaredMime: v.file.type || 'unknown',
    detectedType: v.detectedType,
    extensionMatchesContent: v.extensionMatches,
    size: v.file.size,
    sha256: vm.sha256,
    width: vm.width ?? undefined,
    height: vm.height ?? undefined,
    duration: vm.duration_sec ?? undefined,
    frameRate: vm.fps ?? undefined,
    lastModified: v.file.lastModified || undefined,
    c2pa: { status: 'not-checked', detail: 'Video container C2PA provenance is not checked in this phase.' },
    trustedHashMatch: hashMatch,
  }

  const faceCompleted = data.frame_results.filter((f) => f.face_status === 'completed' && f.face_fake_score !== null)
  const faceFlagged = faceCompleted.filter((f) => (f.face_fake_score ?? 0) >= 0.7)
  const aiCompleted = data.frame_results.filter((f) => f.ai_status === 'completed' && f.ai_score !== null)
  const aiFlagged = aiCompleted.filter((f) => (f.ai_score ?? 0) >= 0.75)

  const agents: AgentRun[] = data.agent_assessment.tool_trace.map((step) => {
    const mapped = TOOL_LABELS[step.tool] ?? { id: 'report' as AgentId, name: step.tool }
    const findings: Finding[] = []
    if (step.tool === 'video_frame_extraction') {
      findings.push({ label: 'SHA-256', value: vm.sha256, origin: 'real', severity: 'ok' })
      if (vm.duration_sec !== null) {
        findings.push({ label: 'Duration', value: `${vm.duration_sec}s (${vm.fps ?? '—'} fps)`, origin: 'real', severity: 'info' })
      }
      findings.push({ label: 'Sampled frames', value: `${data.frame_results.length} frame(s) at ${vm.sample_interval_sec}s interval`, origin: 'real', severity: 'info' })
    } else if (step.tool === 'deepfake_detection') {
      for (const f of data.frame_results) {
        findings.push({
          label: `t=${f.timestamp_sec}s (frame ${f.frame_index})`,
          value: f.face_status === 'completed' && f.face_fake_score !== null
            ? `Raw model score (uncalibrated): ${formatModelScore(f.face_fake_score)} (${f.face_fake_score >= 0.7 ? 'flagged' : 'low'})`
            : `Status: ${f.face_status} (no face)`,
          origin: 'external',
          severity: f.face_fake_score !== null && f.face_fake_score >= 0.7 ? 'warning' : 'info',
        })
      }
    } else if (step.tool === 'ai_image_detection') {
      for (const f of data.frame_results) {
        findings.push({
          label: `t=${f.timestamp_sec}s (frame ${f.frame_index})`,
          value: f.ai_status === 'completed' && f.ai_score !== null
            ? `Raw model score (uncalibrated): ${formatModelScore(f.ai_score)} (${f.ai_score >= 0.75 ? 'flagged' : 'low'})`
            : `Status: ${f.ai_status}`,
          origin: 'external',
          severity: f.ai_score !== null && f.ai_score >= 0.75 ? 'warning' : 'info',
        })
      }
    }
    return {
      id: mapped.id,
      name: mapped.name,
      status: step.status,
      activity: step.detail,
      progress: 100,
      findings,
      model:
        step.tool === 'deepfake_detection'
          ? 'MS-EffGCViT B0'
          : step.tool === 'ai_image_detection'
            ? 'Ateeqq/ai-vs-human-image-detector'
            : undefined,
      startedAt: now,
      finishedAt: now,
      error: step.status === 'failed' ? step.detail : undefined,
    }
  })

  const assessment: Assessment = {
    classification: mapBackendOutcome(data.agent_assessment.outcome),
    backendOutcome: data.agent_assessment.outcome,
    summary: data.agent_assessment.summary,
    confidenceNote: data.agent_assessment.confidence_note,
    dimensions: {
      aiLikelihood: {
        label: 'Face Manipulation Score (frames)',
        value: null,
        display: faceCompleted.length > 0 ? `${faceFlagged.length}/${faceCompleted.length} flagged` : 'Skipped (no faces)',
        note: `Raw model score (uncalibrated) · MS-EffGCViT B0 on ${faceCompleted.length}/${data.frame_results.length} sampled frames. Higher = stronger face-manipulation signal; lower = stronger real-face signal. Independent signal, never averaged.`,
        origin: faceCompleted.length > 0 ? 'external' : 'not-configured',
      },
      aiGeneration: {
        label: 'AI-Generation Score (frames)',
        value: null,
        display: aiCompleted.length > 0 ? `${aiFlagged.length}/${aiCompleted.length} flagged` : 'Unavailable',
        note: `Raw model score (uncalibrated) · Ateeqq/ai-vs-human-image-detector on ${aiCompleted.length}/${data.frame_results.length} sampled frames. Higher = stronger AI-generation signal; lower = stronger human-image signal. Independent signal, never averaged.`,
        origin: aiCompleted.length > 0 ? 'external' : 'not-configured',
      },
      provenance: {
        label: 'Video provenance',
        value: null,
        display: 'Not checked',
        note: 'Video C2PA provenance is not checked in this phase.',
        origin: 'not-configured',
      },
      metadata: {
        label: 'Sampled frames',
        value: null,
        display: `${data.frame_results.length} frame(s)`,
        note: `Sampled at ${vm.sample_interval_sec}s intervals (max ${vm.max_frames}).`,
        origin: 'real',
      },
    },
    evidence: data.agent_assessment.evidence,
    limitations: data.agent_assessment.limitations,
    conflicts: hashMatch === false ? ['The file does not match the supplied trusted SHA-256 hash.'] : [],
    unresolved: data.agent_assessment.unresolved.filter(
      (item) => !item.toLowerCase().includes('external source discovery'),
    ),
    nextSteps: [
      'Inspect per-frame findings inside the Agent pipeline for timestamp-level details.',
      'Remember that frame-based sampling does not inspect every frame or audio tracks.',
    ],
    methodology:
      'TruVion samples representative video frames and evaluates each frame independently using both detectors without averaging scores.',
  }

  investigationStore.upsert({
    ...inv,
    status: 'completed',
    metadata: fileMetadata,
    agents,
    assessment,
  })
  return inv.id
}

export async function checkBackend(apiUrl: string): Promise<BackendHealth> {
  const base = resolveSafeBackendUrl(apiUrl)
  let res: Response
  try {
    res = await fetch(`${base}/health`, { signal: AbortSignal.timeout(4000) })
  } catch {
    throw new Error('Backend unreachable. Verify the FastAPI server is running.')
  }
  if (!res.ok) throw new Error(`Backend responded with HTTP ${res.status}`)
  return (await res.json()) as BackendHealth
}

interface PersistedInvestigationSummary {
  id: string
  filename: string
  media_type: 'image' | 'video'
  status: string
  result: string
  created_at: string
}

interface PersistedInvestigationDetail extends PersistedInvestigationSummary {
  media_url?: string | null
  media_mime?: string | null
  report: (BackendAnalyzeResponse | BackendVideoResponse) & {
    media_storage?: {
      bucket: string
      path: string
      mime_type: string
      filename: string
      size: number
    }
  }
}

function mapPersistedSummary(row: PersistedInvestigationSummary): Investigation {
  const modality: Modality = row.media_type === 'video' ? 'video' : 'image'
  const createdAt = Date.parse(row.created_at) || Date.now()
  return {
    id: row.id,
    mode: 'live',
    filename: row.filename,
    modality,
    mimeType: modality === 'video' ? 'video/*' : 'image/*',
    size: 0,
    createdAt,
    status: 'completed',
    backendStatus: row.status,
    options: ['full'],
    agents: [],
    sources: [],
    assessment: {
      classification: mapBackendOutcome(row.result),
      backendOutcome: row.result as Assessment['backendOutcome'],
      summary: '',
      dimensions: {
        aiLikelihood: { label: 'Face Manipulation Score', value: null, display: '—', note: 'Raw model score (uncalibrated)', origin: 'external' },
        provenance: { label: 'Provenance', value: null, display: '—', note: '', origin: 'real' },
        metadata: { label: 'Metadata', value: null, display: '—', note: '', origin: 'real' },
      },
      evidence: [],
      conflicts: [],
      unresolved: [],
      nextSteps: [],
      methodology: '',
    },
  }
}

export async function fetchInvestigationsHistory(apiUrl: string, limit = 20): Promise<Investigation[]> {
  const base = resolveSafeBackendUrl(apiUrl)
  const authHeaders = await getAuthHeaders(apiUrl)
  let res: Response
  try {
    res = await fetch(`${base}/api/investigations?limit=${limit}`, {
      headers: authHeaders,
      signal: AbortSignal.timeout(8000),
    })
  } catch {
    throw new Error('Could not reach the TruVion backend to load investigation history.')
  }
  await handleUnauthorizedResponse(res)
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { detail?: unknown }
    throw new Error(typeof body.detail === 'string' ? body.detail : `Failed to load history (HTTP ${res.status}).`)
  }
  const data = (await res.json()) as { items?: PersistedInvestigationSummary[] }
  return (data.items ?? []).map(mapPersistedSummary)
}

export async function fetchInvestigationById(apiUrl: string, id: string): Promise<Investigation | null> {
  const base = resolveSafeBackendUrl(apiUrl)
  const authHeaders = await getAuthHeaders(apiUrl)
  let res: Response
  try {
    res = await fetch(`${base}/api/investigations/${encodeURIComponent(id)}`, {
      headers: authHeaders,
      signal: AbortSignal.timeout(8000),
    })
  } catch {
    throw new Error('Could not reach the TruVion backend to load this investigation.')
  }
  await handleUnauthorizedResponse(res)
  if (res.status === 404 || res.status === 400) return null
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { detail?: unknown }
    throw new Error(typeof body.detail === 'string' ? body.detail : `Failed to load investigation (HTTP ${res.status}).`)
  }
  const detail = (await res.json()) as PersistedInvestigationDetail
  const createdAt = Date.parse(detail.created_at) || Date.now()
  const report = detail.report

  if (detail.media_type === 'video' && 'frame_results' in report) {
    const vm = report.video_metadata
    const faceCompleted = report.frame_results.filter((f) => f.face_status === 'completed' && f.face_fake_score !== null)
    const faceFlagged = faceCompleted.filter((f) => (f.face_fake_score ?? 0) >= 0.7)
    const aiCompleted = report.frame_results.filter((f) => f.ai_status === 'completed' && f.ai_score !== null)
    const aiFlagged = aiCompleted.filter((f) => (f.ai_score ?? 0) >= 0.75)

    return {
      id: detail.id,
      mode: 'live',
      filename: detail.filename,
      modality: 'video',
      mimeType: detail.media_mime ?? 'video/*',
      size: report.media_storage?.size ?? 0,
      createdAt,
      status: 'completed',
      backendStatus: detail.status,
      previewUrl: detail.media_url ?? undefined,
      options: ['full'],
      sources: [],
      metadata: {
        filename: detail.filename,
        declaredMime: detail.media_mime ?? 'video/*',
        detectedType: detail.media_mime ?? 'video/*',
        extensionMatchesContent: true,
        size: report.media_storage?.size ?? 0,
        sha256: vm.sha256,
        width: vm.width ?? undefined,
        height: vm.height ?? undefined,
        duration: vm.duration_sec ?? undefined,
        frameRate: vm.fps ?? undefined,
        c2pa: { status: 'not-checked', detail: 'Video container C2PA provenance is not checked in this phase.' },
      },
      agents: report.agent_assessment.tool_trace.map((step) => ({
        id: TOOL_LABELS[step.tool]?.id ?? 'report',
        name: TOOL_LABELS[step.tool]?.name ?? step.tool,
        status: step.status,
        activity: step.detail,
        progress: 100,
        findings: [],
        error: step.status === 'failed' ? step.detail : undefined,
      })),
      assessment: {
        classification: mapBackendOutcome(report.agent_assessment.outcome),
        backendOutcome: report.agent_assessment.outcome,
        summary: report.agent_assessment.summary,
        confidenceNote: report.agent_assessment.confidence_note,
        dimensions: {
          aiLikelihood: {
            label: 'Face Manipulation Score (frames)',
            value: null,
            display: faceCompleted.length > 0 ? `${faceFlagged.length}/${faceCompleted.length} flagged` : 'Skipped (no faces)',
            note: `Raw model score (uncalibrated) · MS-EffGCViT B0 on ${faceCompleted.length}/${report.frame_results.length} sampled frames. Higher = stronger face-manipulation signal; lower = stronger real-face signal. Independent signal, never averaged.`,
            origin: faceCompleted.length > 0 ? 'external' : 'not-configured',
          },
          aiGeneration: {
            label: 'AI-Generation Score (frames)',
            value: null,
            display: aiCompleted.length > 0 ? `${aiFlagged.length}/${aiCompleted.length} flagged` : 'Unavailable',
            note: `Raw model score (uncalibrated) · Ateeqq/ai-vs-human-image-detector on ${aiCompleted.length}/${report.frame_results.length} sampled frames. Higher = stronger AI-generation signal; lower = stronger human-image signal. Independent signal, never averaged.`,
            origin: aiCompleted.length > 0 ? 'external' : 'not-configured',
          },
          provenance: { label: 'Video provenance', value: null, display: 'Not checked', note: 'Video C2PA provenance is not checked.', origin: 'not-configured' },
          metadata: { label: 'Sampled frames', value: null, display: `${report.frame_results.length} frame(s)`, note: `Sampled at ${vm.sample_interval_sec}s intervals.`, origin: 'real' },
        },
        evidence: report.agent_assessment.evidence,
        limitations: report.agent_assessment.limitations,
        conflicts: [],
        unresolved: report.agent_assessment.unresolved.filter(
          (item) => !item.toLowerCase().includes('external source discovery'),
        ),
        nextSteps: ['Inspect per-frame findings inside the Agent pipeline for timestamp-level details.'],
        methodology: 'TruVion samples representative video frames and evaluates each frame independently using both detectors without averaging scores.',
      },
    }
  }

  const imgReport = report as BackendAnalyzeResponse
  const meta = imgReport.forensic_analysis?.metadata ?? null
  const c2pa = imgReport.forensic_analysis?.c2pa ?? null
  const detection = imgReport.detection
  const aiDetection = imgReport.ai_detection ?? null
  const aiStep = imgReport.agent_assessment.tool_trace.find((s) => s.tool === 'ai_image_detection')
  const faceStep = imgReport.agent_assessment.tool_trace.find((s) => s.tool === 'deepfake_detection')
  const cameraDesc = [meta?.camera?.make, meta?.camera?.model].filter(Boolean).join(' ')

  const savedSources = imgReport.sources ?? []
  const topSource = savedSources[0]

  return {
    id: detail.id,
    mode: 'live',
    filename: detail.filename,
    modality: 'image',
    mimeType: detail.media_mime ?? (meta?.format ? `image/${meta.format.toLowerCase()}` : 'image/*'),
    size: detail.report.media_storage?.size ?? 0,
    createdAt,
    status: 'completed',
    backendStatus: detail.status,
    previewUrl: detail.media_url ?? undefined,
    options: ['full'],
    sources: savedSources,
    metadata: {
      filename: detail.filename,
      declaredMime: detail.media_mime ?? (meta?.format ? `image/${meta.format.toLowerCase()}` : 'image/*'),
      detectedType: meta?.format ? `image/${meta.format.toLowerCase()}` : 'image/*',
      extensionMatchesContent: true,
      size: detail.report.media_storage?.size ?? 0,
      sha256: meta?.sha256 ?? '',
      width: meta?.width ?? undefined,
      height: meta?.height ?? undefined,
      creationTime: meta?.timestamps?.datetime_original ?? meta?.timestamps?.datetime ?? undefined,
      device: cameraDesc || undefined,
      software: meta?.software ?? undefined,
      exifPresent: meta?.exif_present,
      gpsPresent: meta?.gps_present,
      observations: meta?.observations,
      c2pa: c2pa
        ? { status: c2pa.status, detail: c2pa.detail }
        : { status: 'not-checked', detail: 'Preliminary C2PA scan did not complete.' },
    },
    agents: imgReport.agent_assessment.tool_trace.map((step) => ({
      id: TOOL_LABELS[step.tool]?.id ?? 'report',
      name: TOOL_LABELS[step.tool]?.name ?? step.tool,
      status: step.status,
      activity: step.detail,
      progress: 100,
      findings: [],
      model:
        step.tool === 'deepfake_detection'
          ? detection?.model ?? 'MS-EffGCViT B0'
          : step.tool === 'ai_image_detection'
            ? aiDetection?.model ?? 'Ateeqq/ai-vs-human-image-detector'
            : undefined,
      error: step.status === 'failed' ? step.detail : undefined,
    })),
    assessment: {
      classification: mapBackendOutcome(imgReport.agent_assessment.outcome),
      backendOutcome: imgReport.agent_assessment.outcome,
      summary: imgReport.agent_assessment.summary,
      confidenceNote: imgReport.agent_assessment.confidence_note,
      dimensions: {
        aiLikelihood: detection
          ? { label: 'Face Manipulation Score', value: detection.fake_score, display: formatModelScore(detection.fake_score), note: `Raw model score (uncalibrated) · ${detection.model} (cropped face): ${detection.interpretation}. Higher = stronger face-manipulation signal; lower = stronger real-face signal. Independent signal, not a calibrated probability—do not compare directly with AI-Generation Score.`, origin: 'external' }
          : { label: 'Face Manipulation Score', value: null, display: faceStep?.status === 'failed' ? 'Failed' : 'Skipped (no face)', note: faceStep?.detail ?? imgReport.message ?? 'Face manipulation classification did not run.', origin: 'not-configured' },
        aiGeneration: aiDetection
          ? { label: 'AI-Generation Score', value: aiDetection.ai_score, display: formatModelScore(aiDetection.ai_score), note: `Raw model score (uncalibrated) · ${aiDetection.model} (full image): ${aiDetection.interpretation}. Higher = stronger AI-generation signal; lower = stronger human-image signal. Independent signal, not a calibrated probability—do not compare directly with Face Manipulation Score.`, origin: 'external' }
          : { label: 'AI-Generation Score', value: null, display: aiStep?.status === 'failed' ? 'Failed' : 'Skipped', note: aiStep?.detail ?? 'Full-image AI-generation detection did not run.', origin: 'not-configured' },
        ...(topSource
          ? {
              sourceMatch: {
                label: 'User-supplied reference',
                value: topSource.similarity,
                display: `${Math.round(topSource.similarity * 100)}% (${topSource.matchLabel ?? topSource.status})`,
                note: topSource.limitation ?? 'User-supplied local reference comparison.',
                origin: 'real' as const,
              },
            }
          : {}),
        provenance: { label: 'C2PA preliminary scan', value: null, display: c2pa?.status === 'manifest-detected' ? 'Marker detected (unverified)' : 'No markers found', note: c2pa?.detail ?? 'Preliminary C2PA scan did not complete.', origin: c2pa ? 'real' : 'not-configured' },
        metadata: { label: 'Metadata & EXIF', value: null, display: meta ? (meta.exif_present ? 'EXIF recorded' : 'No EXIF metadata') : 'Unavailable', note: meta?.observations?.[0] ?? 'Metadata extraction did not complete.', origin: meta ? 'real' : 'not-configured' },
      },
      evidence: imgReport.agent_assessment.evidence,
      limitations: imgReport.agent_assessment.limitations,
      conflicts: buildDetectorConflicts(detection?.fake_score ?? null, aiDetection?.ai_score ?? null),
      unresolved: imgReport.agent_assessment.unresolved.filter(
        (item) => !item.toLowerCase().includes('external source discovery'),
      ),
      nextSteps: ['Review the model scores alongside the provisional threshold and calibration limitations.'],
      methodology: 'TruVion combines deepfake detection, SHA-256/EXIF metadata extraction, and preliminary C2PA marker scanning through a deterministic evaluator.',
    },
  }
}
