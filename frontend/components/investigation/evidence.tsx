'use client'

/* eslint-disable @next/next/no-img-element -- user-supplied blob: URLs cannot go through next/image */
import { useState } from 'react'
import { ExternalLink, SearchX } from 'lucide-react'
import { CredibilityBadge, OriginBadge } from '@/components/truvion/badges'
import { EmptyState, KeyValue } from '@/components/truvion/page'
import { formatBytes, formatDate, formatDuration } from '@/lib/format'
import type { DiffRegion, Investigation, Keyframe, SourceMatch } from '@/lib/types'
import { cn } from '@/lib/utils'

export function MediaPreview({ inv, showRegions = true }: { inv: Investigation; showRegions?: boolean }) {
  if (!inv.previewUrl) {
    return <div className="flex aspect-video items-center justify-center rounded-lg bg-muted text-xs text-muted-foreground">Preview not retained after reload — media bytes are never persisted.</div>
  }
  if (inv.modality === 'video') return <video src={inv.previewUrl} controls className="w-full rounded-lg bg-foreground" aria-label={`Video ${inv.filename}`} />
  if (inv.modality === 'audio') return <audio src={inv.previewUrl} controls className="w-full" aria-label={`Audio ${inv.filename}`} />
  if (inv.modality === 'document') return <iframe src={inv.previewUrl} title={inv.filename} className="aspect-[3/4] w-full rounded-lg border border-border" sandbox="" />
  return (
    <div className="relative overflow-hidden rounded-lg bg-muted">
      <img src={inv.previewUrl} alt={`Uploaded media ${inv.filename}`} className="w-full" />
      {showRegions && inv.diffRegions?.map((r) => <RegionBox key={r.label} r={r} />)}
    </div>
  )
}

function RegionBox({ r }: { r: DiffRegion }) {
  return (
    <div className="absolute rounded-sm border-2 border-destructive" style={{ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` }}>
      <span className="absolute -top-6 left-0 rounded bg-destructive px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-destructive-foreground">{r.label}</span>
    </div>
  )
}

export function MetadataList({ inv }: { inv: Investigation }) {
  const m = inv.metadata
  if (!m) return <p className="text-sm text-muted-foreground">Metadata agent has not finished yet.</p>
  const origin = inv.mode === 'demo' ? 'demo' : 'real'
  return (
    <div className="flex flex-col gap-3">
      <OriginBadge origin={origin} className="w-fit" />
      <dl>
        <KeyValue label="Filename" value={m.filename} />
        <KeyValue label="Declared type" value={m.declaredMime || '—'} mono />
        <KeyValue label="Detected from bytes" value={m.detectedType} mono />
        <KeyValue label="Extension matches content" value={m.extensionMatchesContent ? 'Yes' : 'No — mismatch'} />
        <KeyValue label="Size" value={formatBytes(m.size)} />
        <KeyValue label="SHA-256" value={m.sha256} mono />
        {m.trustedHashMatch !== undefined && m.trustedHashMatch !== null && (
          <KeyValue label="Trusted hash" value={m.trustedHashMatch ? 'Exact match' : 'Does not match'} />
        )}
        {m.width && <KeyValue label="Dimensions" value={`${m.width} × ${m.height}`} />}
        {m.duration !== undefined && <KeyValue label="Duration" value={formatDuration(m.duration)} />}
        {m.frameRate && <KeyValue label="Frame rate" value={`${m.frameRate} fps`} />}
        {m.encoding && <KeyValue label="Encoding" value={m.encoding} />}
        {m.device && <KeyValue label="Capture device" value={m.device} />}
        {m.software && <KeyValue label="Software tag" value={m.software} />}
        {m.exifPresent !== undefined && <KeyValue label="EXIF metadata" value={m.exifPresent ? 'Present' : 'Not present'} />}
        {m.gpsPresent !== undefined && <KeyValue label="GPS tag" value={m.gpsPresent ? 'Present (omitted)' : 'Not present'} />}
        <KeyValue label="Creation time (embedded)" value={m.creationTime ?? 'Not present'} />
        {m.lastModified && <KeyValue label="File last modified" value={formatDate(m.lastModified)} />}
        <KeyValue label="C2PA Content Credentials" value={`${m.c2pa.status.replace('-', ' ')} — ${m.c2pa.detail}`} />
      </dl>
      {m.observations && m.observations.length > 0 && (
        <ul className="flex flex-col gap-1.5 rounded-lg bg-secondary/50 p-3 text-xs text-muted-foreground">
          {m.observations.map((obs, idx) => (
            <li key={idx}>• {obs}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function SourceList({ sources, investigationMode }: { sources: SourceMatch[]; investigationMode: Investigation['mode'] }) {
  if (sources.length === 0) {
    return (
      <EmptyState
        icon={SearchX}
        title="No sources found"
        description={
          investigationMode === 'local'
            ? 'Source discovery needs a search provider. Connect the backend in Settings to search the web for earlier appearances.'
            : 'No earlier appearances were found. This does not prove the content is original.'
        }
      />
    )
  }
  const sorted = [...sources].sort((a, b) => (a.publishedAt ?? '').localeCompare(b.publishedAt ?? ''))
  return (
    <ol className="relative flex flex-col gap-4 border-l border-border pl-6">
      {sorted.map((s) => (
        <li key={s.id} className="relative flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
          <span className={cn('absolute top-5 -left-[29px] size-2.5 rounded-full ring-4 ring-background', s.isEarliest ? 'bg-primary' : 'bg-lavender')} aria-hidden="true" />
          <div className="flex flex-col gap-3 sm:flex-row">
            {s.referenceImage && <img src={s.referenceImage} alt={`Reference from ${s.publisher}`} className="aspect-video w-full rounded-md object-cover sm:w-40" />}
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                {s.isEarliest && <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-medium text-primary-foreground">Earliest found</span>}
                <CredibilityBadge tier={s.credibility} />
                <OriginBadge origin={s.origin} />
              </div>
              <h3 className="font-semibold">{s.title}</h3>
              <p className="text-xs text-muted-foreground">
                {s.publisher} · {formatDate(s.publishedAt)}
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">{s.credibilityNote}</p>
            </div>
            <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
              <span className="font-heading text-xl font-semibold">{Math.round(s.similarity * 100)}%</span>
              <span className="text-xs text-muted-foreground">visual similarity</span>
              <span className="text-xs capitalize text-muted-foreground">{s.status}</span>
            </div>
          </div>
          {s.differences.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {s.differences.map((d) => (
                <li key={d} className="rounded-md bg-secondary px-2 py-1 text-xs">{d}</li>
              ))}
            </ul>
          )}
          {s.url.startsWith('http') && (
            <a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex w-fit items-center gap-1 text-xs font-medium hover:underline">
              Open source <ExternalLink className="size-3" aria-hidden="true" />
            </a>
          )}
        </li>
      ))}
    </ol>
  )
}

export function ComparisonViewer({ inv }: { inv: Investigation }) {
  const reference = inv.sources.find((s) => s.referenceImage && inv.modality === 'image')
  const [split, setSplit] = useState(50)
  if (!reference || !inv.previewUrl) {
    return <p className="text-sm text-muted-foreground">No image reference available for side-by-side comparison.</p>
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="relative overflow-hidden rounded-lg bg-muted select-none">
        <img src={reference.referenceImage} alt={`Reference from ${reference.publisher}`} className="w-full" />
        <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
          <img src={inv.previewUrl} alt="Uploaded media" className="w-full" />
          {inv.diffRegions?.map((r) => <RegionBox key={r.label} r={r} />)}
        </div>
        <div className="absolute inset-y-0 w-0.5 bg-primary-foreground shadow" style={{ left: `${split}%` }} aria-hidden="true" />
        <span className="absolute top-3 left-3 rounded bg-foreground/80 px-2 py-0.5 text-xs text-background">Uploaded</span>
        <span className="absolute top-3 right-3 rounded bg-foreground/80 px-2 py-0.5 text-xs text-background">Reference</span>
      </div>
      <label className="flex items-center gap-3 text-xs text-muted-foreground">
        Wipe
        <input type="range" min={0} max={100} value={split} onChange={(e) => setSplit(Number(e.target.value))} className="flex-1 accent-primary" aria-label="Comparison wipe position" />
      </label>
    </div>
  )
}

export function KeyframeStrip({ frames }: { frames: Keyframe[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {frames.map((f) => (
        <figure key={f.time} className={cn('flex flex-col gap-2 rounded-lg border p-3', f.flagged ? 'border-destructive/40 bg-destructive/5' : 'border-border')}>
          <div className="grid grid-cols-2 gap-2">
            <img src={f.image} alt={`Uploaded frame at ${f.time}s`} className="aspect-video w-full rounded object-cover" />
            {f.referenceImage ? (
              <img src={f.referenceImage} alt={`Reference frame at ${f.time}s`} className="aspect-video w-full rounded object-cover" />
            ) : (
              <div className="flex aspect-video items-center justify-center rounded bg-muted text-[11px] text-muted-foreground">No reference</div>
            )}
          </div>
          <figcaption className="flex items-start justify-between gap-2 text-xs">
            <span className="font-mono">{f.time.toFixed(1)}s</span>
            <span className={cn('text-right', f.flagged ? 'text-destructive' : 'text-muted-foreground')}>{f.note}</span>
          </figcaption>
        </figure>
      ))}
    </div>
  )
}
