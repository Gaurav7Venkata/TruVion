export type Modality = 'image' | 'video' | 'audio' | 'document'

/**
 * Where a result came from. Every finding in Truvion carries one of these so
 * real analysis can never be confused with sample data.
 *  - real: computed from the actual uploaded bytes (hash, magic bytes, dimensions…)
 *  - external: returned by a connected model / search provider via the backend
 *  - demo: predefined demonstration data
 *  - not-configured: the capability needs an integration that is not connected
 */
export type DataOrigin = 'real' | 'external' | 'demo' | 'not-configured'

export type InvestigationMode = 'local' | 'live' | 'demo'

export type AnalysisOption = 'detection' | 'source' | 'metadata' | 'provenance' | 'cross' | 'full'

export type AgentId =
  | 'metadata'
  | 'detection'
  | 'ai_detection'
  | 'provenance'
  | 'source'
  | 'cross'
  | 'credibility'
  | 'report'

export type AgentStatus = 'queued' | 'running' | 'completed' | 'skipped' | 'failed'

export type Severity = 'ok' | 'info' | 'warning' | 'critical'

export interface Finding {
  label: string
  value: string
  origin: DataOrigin
  severity?: Severity
}

export interface AgentRun {
  id: AgentId
  name: string
  status: AgentStatus
  activity: string
  progress: number
  findings: Finding[]
  startedAt?: number
  finishedAt?: number
  error?: string
  model?: string
}

export type Classification =
  | 'VERIFIED PROVENANCE'
  | 'LIKELY AUTHENTIC'
  | 'SUSPICIOUS'
  | 'LIKELY MANIPULATED'
  | 'INCONCLUSIVE'

export type CredibilityTier = 'official' | 'established' | 'unknown' | 'low'

export interface SourceMatch {
  id: string
  title: string
  url: string
  publisher: string
  publishedAt?: string
  similarity: number
  credibility: CredibilityTier
  credibilityNote: string
  differences: string[]
  status: 'matched' | 'partial' | 'conflicting'
  referenceImage?: string
  sha256?: string
  isEarliest?: boolean
  origin: DataOrigin
  matchLabel?: string
  sourceType?: string
  limitation?: string
}

export type C2paStatus = 'not-checked' | 'not-found' | 'manifest-detected' | 'verified' | 'invalid'

export interface FileMetadata {
  filename: string
  declaredMime: string
  detectedType: string
  extensionMatchesContent: boolean
  size: number
  sha256: string
  width?: number
  height?: number
  duration?: number
  frameRate?: number
  lastModified?: number
  creationTime?: string
  device?: string
  encoding?: string
  software?: string
  exifPresent?: boolean
  gpsPresent?: boolean
  observations?: string[]
  c2pa: { status: C2paStatus; detail: string }
  trustedHashMatch?: boolean | null
}

export interface ScoreDimension {
  label: string
  value: number | null
  display: string
  note: string
  origin: DataOrigin
}

export interface Assessment {
  classification: Classification
  backendOutcome?: 'Likely Authentic' | 'Potentially Manipulated' | 'Potentially AI-Generated' | 'Inconclusive'
  summary: string
  confidenceNote?: string
  dimensions: {
    aiLikelihood: ScoreDimension
    aiGeneration?: ScoreDimension
    sourceMatch?: ScoreDimension
    provenance: ScoreDimension
    metadata: ScoreDimension
    credibility?: ScoreDimension
  }
  evidence: string[]
  limitations?: string[]
  conflicts: string[]
  unresolved: string[]
  nextSteps: string[]
  methodology: string
}

export interface Keyframe {
  time: number
  image: string
  referenceImage?: string
  note?: string
  flagged?: boolean
}

export interface DiffRegion {
  x: number
  y: number
  w: number
  h: number
  label: string
}

export interface Investigation {
  id: string
  mode: InvestigationMode
  scenarioId?: string
  filename: string
  modality: Modality
  mimeType: string
  size: number
  createdAt: number
  status: 'running' | 'completed' | 'failed'
  backendStatus?: string
  options: AnalysisOption[]
  agents: AgentRun[]
  metadata?: FileMetadata
  sources: SourceMatch[]
  assessment?: Assessment
  previewUrl?: string
  keyframes?: Keyframe[]
  diffRegions?: DiffRegion[]
  trustedHash?: string
}
