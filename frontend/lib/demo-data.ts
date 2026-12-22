'use client'

import { newInvestigationId } from './format'
import { initialAgents } from './orchestrator'
import { investigationStore } from './store'
import type { AgentId, Assessment, Finding, Investigation, SourceMatch } from './types'

/**
 * DEMO ANALYSIS — predefined, clearly labelled example results from a
 * controlled sample dataset. None of this comes from a real model or search.
 */

interface Scenario {
  id: string
  title: string
  blurb: string
  filename: string
  modality: Investigation['modality']
  mimeType: string
  size: number
  previewUrl: string
  build: () => Pick<Investigation, 'metadata' | 'sources' | 'assessment' | 'keyframes' | 'diffRegions'> & {
    findings: Partial<Record<AgentId, Finding[]>>
    models?: Partial<Record<AgentId, string>>
  }
}

const d = (label: string, value: string, severity?: Finding['severity']): Finding => ({
  label,
  value,
  origin: 'demo',
  severity,
})

const dim = (label: string, value: number | null, display: string, note: string) => ({
  label,
  value,
  display,
  note,
  origin: 'demo' as const,
})

export const SCENARIOS: Scenario[] = [
  {
    id: 'authentic-harbor',
    title: 'Authentic reference image',
    blurb: 'A cropped, re-compressed news photo that matches an earlier published original.',
    filename: 'harbor-after-storm.jpg',
    modality: 'image',
    mimeType: 'image/jpeg',
    size: 134_877,
    previewUrl: '/demo/harbor-upload.jpg',
    build: () => {
      const sources: SourceMatch[] = [
        {
          id: 's1',
          title: 'Fishing harbour after overnight storm',
          url: '/demo/harbor-authentic.jpg',
          publisher: 'Coastal Herald (sample dataset)',
          publishedAt: '2026-03-14T07:12:00Z',
          similarity: 94,
          credibility: 'established',
          credibilityNote: 'Sample publisher with consistent attribution and photographer credit.',
          differences: ['Upload is cropped ~8% on all edges', 'Re-encoded at lower JPEG quality', 'Downscaled from 1248px to 1200px'],
          status: 'matched',
          referenceImage: '/demo/harbor-authentic.jpg',
          isEarliest: true,
          origin: 'demo',
        },
        {
          id: 's2',
          title: 'Storm round-up gallery',
          url: '/demo/harbor-authentic.jpg',
          publisher: 'Regional aggregator (sample dataset)',
          publishedAt: '2026-03-14T11:40:00Z',
          similarity: 91,
          credibility: 'unknown',
          credibilityNote: 'Re-publishes content; credits the Coastal Herald as source.',
          differences: ['Same crop as upload', 'Watermark removed'],
          status: 'matched',
          referenceImage: '/demo/harbor-authentic.jpg',
          origin: 'demo',
        },
      ]
      const assessment: Assessment = {
        classification: 'LIKELY AUTHENTIC',
        summary:
          'The upload visually matches an earlier publication from an established sample publisher. Differences are consistent with cropping and re-compression, not content alteration.',
        dimensions: {
          aiLikelihood: dim('AI manipulation likelihood', 8, '8% (demo)', 'Sample detector output. Model confidence is not real-world truth.'),
          sourceMatch: dim('Source match confidence', 94, '94% visual similarity', 'Similarity is not authenticity — it indicates the same scene.'),
          provenance: dim('Provenance status', null, 'No credentials', 'No C2PA manifest. This does not indicate the content is fake.'),
          metadata: dim('Metadata observations', null, 'EXIF stripped', 'Typical for social re-uploads; not evidence of manipulation.'),
          credibility: dim('Source credibility', null, 'Established publisher', 'Two sources; one is a re-publisher, so corroboration is partial.'),
        },
        evidence: [
          'Earliest discoverable appearance: Coastal Herald, 14 Mar 2026 07:12 UTC (sample)',
          'Perceptual hash distance 4/64 between upload and reference (sample)',
          'No localised edit artifacts detected by sample detector',
        ],
        conflicts: [],
        unresolved: ['Original camera file not available to confirm capture time'],
        nextSteps: ['Request the original file from the photographer', 'Check for C2PA credentials on the original'],
        methodology: 'Demo data. Dimensions are reported independently and never combined into a single probability.',
      }
      return {
        metadata: {
          filename: 'harbor-after-storm.jpg',
          declaredMime: 'image/jpeg',
          detectedType: 'image/jpeg',
          extensionMatchesContent: true,
          size: 134_877,
          sha256: '3f9a1c0e7b2d44a8a1f0c6e19d8e2b7741c5d0a93be2f6714c08a2d5e9b31f07',
          width: 1200,
          height: 800,
          lastModified: Date.parse('2026-03-15T09:02:00Z'),
          encoding: 'JPEG, quality ~75 (estimated)',
          c2pa: { status: 'not-found', detail: 'No C2PA Content Credentials embedded (demo).' },
          trustedHashMatch: null,
        },
        sources,
        assessment,
        findings: {
          metadata: [d('SHA-256', '3f9a1c0e7b2d…e9b31f07'), d('EXIF', 'Stripped — common after re-upload', 'info')],
          detection: [d('AI-generation likelihood', '8% (sample model output)', 'ok'), d('Edit artifacts', 'None localised', 'ok')],
          provenance: [d('C2PA', 'No credentials found', 'info')],
          source: [d('Candidates', '2 visual matches'), d('Earliest', 'Coastal Herald · 14 Mar 2026', 'ok')],
          cross: [d('Differences', 'Crop, downscale, re-compression only', 'ok')],
          credibility: [d('Primary publisher', 'Established (sample)', 'ok'), d('Corroboration', 'Partial — second source re-publishes', 'info')],
          report: [d('Final classification', 'LIKELY AUTHENTIC')],
        },
        models: { detection: 'sample-image-detector (demo)' },
      }
    },
  },
  {
    id: 'manipulated-bridge',
    title: 'Manipulated image',
    blurb: 'A bridge photo with a cloned region and a concealed area compared against its reference.',
    filename: 'bridge-incident.jpg',
    modality: 'image',
    mimeType: 'image/jpeg',
    size: 106_486,
    previewUrl: '/demo/bridge-manipulated.jpg',
    build: () => ({
      metadata: {
        filename: 'bridge-incident.jpg',
        declaredMime: 'image/jpeg',
        detectedType: 'image/jpeg',
        extensionMatchesContent: true,
        size: 106_486,
        sha256: 'b81e44c2a90f3d6e7a15c2f8e0d91b3a6c4f72e8d05a19c3b7e6f2a4d8c01e95',
        width: 1248,
        height: 832,
        lastModified: Date.parse('2026-06-02T18:44:00Z'),
        creationTime: '2026:06:02 18:41:10',
        encoding: 'Adobe Photoshop 26.1 (EXIF Software tag)',
        c2pa: { status: 'not-found', detail: 'No C2PA Content Credentials embedded (demo).' },
        trustedHashMatch: null,
      },
      diffRegions: [
        { x: 58, y: 45, w: 18, h: 12, label: 'Cloned region (copy-move)' },
        { x: 12, y: 70, w: 14, h: 16, label: 'Concealed area (blur fill)' },
      ],
      sources: [
        {
          id: 's1',
          title: 'River crossing reopens after inspection',
          url: '/demo/bridge-reference.jpg',
          publisher: 'Metro Transport Authority (sample dataset)',
          publishedAt: '2026-05-28T10:00:00Z',
          similarity: 82,
          credibility: 'official',
          credibilityNote: 'Official institutional source in the sample dataset.',
          differences: [
            'Rectangular region near the right span duplicated from the bridge deck',
            'Area over the water at lower-left replaced with a blurred fill',
            'Upload created 5 days after reference publication',
          ],
          status: 'conflicting',
          referenceImage: '/demo/bridge-reference.jpg',
          isEarliest: true,
          origin: 'demo',
        },
      ],
      assessment: {
        classification: 'LIKELY MANIPULATED',
        summary:
          'An earlier official reference shows the same scene without two regions present in the upload. Localised differences are consistent with copy-move and concealment edits.',
        dimensions: {
          aiLikelihood: dim('AI manipulation likelihood', 71, '71% (demo)', 'Sample detector flags localised edits; it is not proof on its own.'),
          sourceMatch: dim('Source match confidence', 82, '82% visual similarity', 'High similarity with localised conflicts.'),
          provenance: dim('Provenance status', null, 'No credentials', 'No C2PA manifest on upload or reference.'),
          metadata: dim('Metadata observations', null, 'Editing software tag', 'EXIF Software indicates Photoshop processing.'),
          credibility: dim('Source credibility', null, 'Official reference', 'Reference published by an official sample institution.'),
        },
        evidence: [
          'Two localised regions differ from the earlier official reference (sample)',
          'EXIF Software tag: Adobe Photoshop 26.1 (sample)',
          'Error-level pattern inconsistent around the right span (sample)',
        ],
        conflicts: ['Upload claims to show the bridge on 2 Jun; reference from 28 May shows no damage'],
        unresolved: ['Who first published the altered version?'],
        nextSteps: ['Contact the transport authority for original imagery', 'Search for earlier copies of the altered version'],
        methodology: 'Demo data. Dimensions are reported independently and never combined into a single probability.',
      },
      findings: {
        metadata: [d('Software tag', 'Adobe Photoshop 26.1', 'warning'), d('Created', '02 Jun 2026 18:41')],
        detection: [d('AI/edit likelihood', '71% (sample model output)', 'critical'), d('Copy-move', 'Duplicated region detected', 'critical')],
        provenance: [d('C2PA', 'No credentials found', 'info')],
        source: [d('Candidates', '1 official reference'), d('Earliest', 'Metro Transport Authority · 28 May 2026', 'ok')],
        cross: [d('Localised differences', '2 regions conflict with reference', 'critical')],
        credibility: [d('Reference publisher', 'Official institution (sample)', 'ok')],
        report: [d('Final classification', 'LIKELY MANIPULATED')],
      },
      models: { detection: 'sample-forensics-detector (demo)' },
    }),
  },
  {
    id: 'suspicious-video',
    title: 'Suspicious video',
    blurb: 'A briefing clip with frame-consistency anomalies and a partial source match.',
    filename: 'press-briefing-clip.mp4',
    modality: 'video',
    mimeType: 'video/mp4',
    size: 237_322,
    previewUrl: '/demo/briefing-suspicious.mp4',
    build: () => ({
      metadata: {
        filename: 'press-briefing-clip.mp4',
        declaredMime: 'video/mp4',
        detectedType: 'video/mp4',
        extensionMatchesContent: true,
        size: 237_322,
        sha256: '5c02e9a7f41b8d3360e2a1c9b7d54f08e6a3c1b92d70f4e85a6b3c2d19e07fa4',
        width: 1280,
        height: 720,
        duration: 5,
        frameRate: 30,
        encoding: 'H.264 / yuv420p, Lavf encoder',
        c2pa: { status: 'not-found', detail: 'No C2PA Content Credentials embedded (demo).' },
        trustedHashMatch: null,
      },
      keyframes: [
        { time: 0.5, image: '/demo/kf-0.5.jpg', referenceImage: '/demo/briefing-reference.jpg', note: 'Consistent with reference' },
        { time: 1.8, image: '/demo/kf-1.8.jpg', referenceImage: '/demo/briefing-reference.jpg', note: 'Consistent with reference' },
        { time: 2.5, image: '/demo/kf-2.5.jpg', referenceImage: '/demo/briefing-reference.jpg', note: 'Mouth-region texture shift (sample)', flagged: true },
        { time: 4.2, image: '/demo/kf-4.2.jpg', referenceImage: '/demo/briefing-reference.jpg', note: 'Lip-sync offset ~120 ms (sample)', flagged: true },
      ],
      sources: [
        {
          id: 's1',
          title: 'Weekly briefing — full recording',
          url: '/demo/briefing-reference.jpg',
          publisher: 'Government press office (sample dataset)',
          publishedAt: '2026-09-09T14:00:00Z',
          similarity: 76,
          credibility: 'official',
          credibilityNote: 'Official sample channel; full-length original.',
          differences: ['Clip is a 5 s excerpt', 'Audio track differs from original at 2.2–4.5 s (sample)'],
          status: 'partial',
          referenceImage: '/demo/briefing-reference.jpg',
          isEarliest: true,
          origin: 'demo',
        },
        {
          id: 's2',
          title: 'Reposted clip with caption',
          url: '/demo/briefing-reference.jpg',
          publisher: 'Anonymous social account (sample dataset)',
          publishedAt: '2026-09-10T08:15:00Z',
          similarity: 97,
          credibility: 'low',
          credibilityNote: 'No attribution; account created recently (sample).',
          differences: ['Identical to upload'],
          status: 'matched',
          referenceImage: '/demo/kf-0.5.jpg',
          origin: 'demo',
        },
      ],
      assessment: {
        classification: 'SUSPICIOUS',
        summary:
          'Visual frames match an official recording, but two keyframes show anomalies and the audio diverges from the original. The earliest copy of the altered clip comes from an unattributed account.',
        dimensions: {
          aiLikelihood: dim('AI manipulation likelihood', 58, '58% (demo)', 'Sample model; borderline result. Treat as an indicator, not a verdict.'),
          sourceMatch: dim('Source match confidence', 76, '76% to official recording', 'Partial match — visuals align, audio diverges.'),
          provenance: dim('Provenance status', null, 'No credentials', 'No C2PA manifest present.'),
          metadata: dim('Metadata observations', null, 'Re-encoded', 'Lavf encoder suggests re-encoding by a tool such as FFmpeg.'),
          credibility: dim('Source credibility', null, 'Mixed', 'Official original vs. low-credibility repost.'),
        },
        evidence: [
          'Keyframes at 2.5 s and 4.2 s flagged for facial-region inconsistency (sample)',
          'Audio diverges from official recording between 2.2 s and 4.5 s (sample)',
          'Altered clip first seen on an unattributed account (sample)',
        ],
        conflicts: ['Visual content matches official source while audio does not'],
        unresolved: ['Was the audio replaced, or is the official recording edited?'],
        nextSteps: ['Obtain the full official recording and compare transcripts', 'Run audio-specific voice-clone analysis'],
        methodology: 'Demo data. Dimensions are reported independently and never combined into a single probability.',
      },
      findings: {
        metadata: [d('Encoder', 'Lavf (re-encoded)', 'warning'), d('Duration', '5.0 s @ 30 fps')],
        detection: [d('Frame consistency', '2 of 4 keyframes flagged', 'warning'), d('AV sync', 'Offset ~120 ms at 4.2 s', 'warning')],
        provenance: [d('C2PA', 'No credentials found', 'info')],
        source: [d('Candidates', '2 matches'), d('Earliest', 'Government press office · 9 Sep 2026', 'ok')],
        cross: [d('Audio', 'Diverges from original 2.2–4.5 s', 'critical'), d('Visual', 'Frames align with original', 'ok')],
        credibility: [d('Original', 'Official (sample)', 'ok'), d('Repost', 'Low credibility (sample)', 'warning')],
        report: [d('Final classification', 'SUSPICIOUS')],
      },
      models: { detection: 'sample-video-detector (demo)' },
    }),
  },
]

const STEPS: { id: AgentId; activity: string; after?: AgentId[] }[] = [
  { id: 'metadata', activity: 'Extracting metadata (demo playback)' },
  { id: 'detection', activity: 'Running sample detector (demo playback)', after: ['metadata'] },
  { id: 'provenance', activity: 'Checking credentials (demo playback)', after: ['metadata'] },
  { id: 'source', activity: 'Searching sample dataset (demo playback)', after: ['metadata'] },
  { id: 'cross', activity: 'Comparing references (demo playback)', after: ['source'] },
  { id: 'credibility', activity: 'Evaluating publishers (demo playback)', after: ['source'] },
  { id: 'report', activity: 'Compiling report (demo playback)', after: ['cross', 'credibility', 'detection', 'provenance'] },
]

/** Plays back a predefined scenario. Every value is labelled as demo data. */
export function runDemoScenario(scenarioId: string) {
  const s = SCENARIOS.find((x) => x.id === scenarioId)
  if (!s) throw new Error('Unknown scenario')
  const built = s.build()
  const id = newInvestigationId()
  investigationStore.upsert({
    id,
    mode: 'demo',
    scenarioId: s.id,
    filename: s.filename,
    modality: s.modality,
    mimeType: s.mimeType,
    size: s.size,
    createdAt: Date.now(),
    status: 'running',
    options: ['full'],
    agents: initialAgents(),
    sources: [],
    previewUrl: s.previewUrl,
    keyframes: built.keyframes,
    diffRegions: built.diffRegions,
  })

  const done = new Set<AgentId>()
  const startedSet = new Set<AgentId>()
  const tick = () => {
    const ready = STEPS.filter((st) => !startedSet.has(st.id) && (st.after ?? []).every((a) => done.has(a)))
    ready.forEach((st) => {
      startedSet.add(st.id)
      const begin = Date.now()
      investigationStore.update(id, (inv) => ({
        ...inv,
        agents: inv.agents.map((a) =>
          a.id === st.id ? { ...a, status: 'running', activity: st.activity, progress: 10, startedAt: begin, model: built.models?.[st.id] } : a,
        ),
      }))
      const duration = 700 + Math.round(Math.random() * 900)
      setTimeout(() => {
        investigationStore.update(id, (inv) => ({ ...inv, agents: inv.agents.map((a) => (a.id === st.id ? { ...a, progress: 60 } : a)) }))
      }, duration / 2)
      setTimeout(() => {
        done.add(st.id)
        investigationStore.update(id, (inv) => {
          const next: Investigation = {
            ...inv,
            agents: inv.agents.map((a) =>
              a.id === st.id
                ? { ...a, status: 'completed', activity: 'Completed (demo)', progress: 100, finishedAt: Date.now(), findings: built.findings[st.id] ?? [] }
                : a,
            ),
          }
          if (st.id === 'metadata') next.metadata = built.metadata
          if (st.id === 'source') next.sources = built.sources
          if (st.id === 'report') {
            next.assessment = built.assessment
            next.status = 'completed'
          }
          return next
        })
        tick()
      }, duration)
    })
  }
  tick()
  return id
}

/* ------------------------- Dashboard & intel samples ------------------------ */

export const DEMO_ACTIVITY = [
  { day: 'Mon', investigations: 18, flagged: 4 },
  { day: 'Tue', investigations: 24, flagged: 6 },
  { day: 'Wed', investigations: 21, flagged: 3 },
  { day: 'Thu', investigations: 32, flagged: 9 },
  { day: 'Fri', investigations: 28, flagged: 7 },
  { day: 'Sat', investigations: 14, flagged: 2 },
  { day: 'Sun', investigations: 19, flagged: 5 },
]

export const DEMO_CONTENT_MIX = [
  { type: 'Image', value: 58 },
  { type: 'Video', value: 24 },
  { type: 'Audio', value: 11 },
  { type: 'Document', value: 7 },
]

export const SAMPLE_PATTERNS = [
  { name: 'Lip-sync replacement on briefing footage', trend: 'Rising', share: 34 },
  { name: 'Copy-move edits on infrastructure photos', trend: 'Stable', share: 22 },
  { name: 'Voice-cloned audio notes', trend: 'Rising', share: 18 },
  { name: 'Recycled disaster imagery with new captions', trend: 'Stable', share: 16 },
  { name: 'Fabricated PDF letterheads', trend: 'Falling', share: 10 },
]

export const SAMPLE_INDICATORS = [
  { name: 'Stripped EXIF + recent upload', count: 142 },
  { name: 'Editing software tag present', count: 97 },
  { name: 'Audio/visual desync', count: 41 },
  { name: 'Extension/content mismatch', count: 18 },
  { name: 'Earlier source with different caption', count: 63 },
]

export const SAMPLE_SOURCE_ALERTS = [
  { publisher: 'Anonymous social account (sample)', note: 'Repeatedly first to post altered clips', level: 'low' as const },
  { publisher: 'Regional aggregator (sample)', note: 'Re-publishes without consistent attribution', level: 'unknown' as const },
  { publisher: 'Metro Transport Authority (sample)', note: 'Official reference source in sample dataset', level: 'official' as const },
]
