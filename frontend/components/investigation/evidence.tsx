'use client'

/* eslint-disable @next/next/no-img-element -- user-supplied blob: and signed URLs cannot go through next/image */
import { useState } from 'react'
import { OriginBadge } from '@/components/truvion/badges'
import { KeyValue } from '@/components/truvion/page'
import { formatBytes, formatDate, formatDuration } from '@/lib/format'
import type { DiffRegion, Investigation, Keyframe } from '@/lib/types'
import { cn } from '@/lib/utils'

export function MediaPreview({ inv, showRegions = true }: { inv: Investigation; showRegions?: boolean }) {
  const [loadFailed, setLoadFailed] = useState(false)

  if (!inv.previewUrl) {
    return (
      <div className="flex aspect-video items-center justify-center rounded-lg bg-muted px-4 text-center text-xs text-muted-foreground">
        No stored media preview available for this investigation.
      </div>
    )
  }
  if (loadFailed) {
    return (
      <div className="flex aspect-video items-center justify-center rounded-lg bg-muted px-4 text-center text-xs text-muted-foreground">
        Stored media preview could not be loaded or its temporary link expired. Refresh the page to request a new link.
      </div>
    )
  }
  if (inv.modality === 'video') {
    return (
      <video
        src={inv.previewUrl}
        controls
        onError={() => setLoadFailed(true)}
        className="w-full rounded-lg bg-foreground"
        aria-label={`Video ${inv.filename}`}
      />
    )
  }
  if (inv.modality === 'audio') return <audio src={inv.previewUrl} controls className="w-full" aria-label={`Audio ${inv.filename}`} />
  if (inv.modality === 'document') return <iframe src={inv.previewUrl} title={inv.filename} className="aspect-[3/4] w-full rounded-lg border border-border" sandbox="" />
  return (
    <div className="relative overflow-hidden rounded-lg bg-muted">
      <img src={inv.previewUrl} alt={`Uploaded media ${inv.filename}`} onError={() => setLoadFailed(true)} className="w-full" />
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
