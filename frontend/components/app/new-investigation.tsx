'use client'

import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { FileUp, FlaskConical, Loader2, ShieldAlert, UploadCloud, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { OriginBadge } from '@/components/truvion/badges'
import { PageHeader, Panel } from '@/components/truvion/page'
import { SCENARIOS, runDemoScenario } from '@/lib/demo-data'
import { ACCEPT_ATTR, MAX_FILE_BYTES } from '@/lib/forensics'
import { formatBytes } from '@/lib/format'
import { runLiveInvestigation, runLocalInvestigation, validateFile, type ValidatedFile } from '@/lib/orchestrator'
import { settingsStore, useSettings } from '@/lib/store'
import type { AnalysisOption } from '@/lib/types'
import { cn } from '@/lib/utils'

const OPTIONS: { id: AnalysisOption; label: string; hint: string }[] = [
  { id: 'full', label: 'Full investigation', hint: 'Run every agent' },
  { id: 'detection', label: 'Deepfake detection', hint: 'Requires a connected model' },
  { id: 'source', label: 'Source discovery', hint: 'Requires a search provider' },
  { id: 'metadata', label: 'Metadata analysis', hint: 'Runs locally' },
  { id: 'provenance', label: 'Provenance verification', hint: 'C2PA scan runs locally' },
  { id: 'cross', label: 'Cross-source verification', hint: 'Uses discovered sources' },
]

export function NewInvestigation({ initialTab }: { initialTab: 'upload' | 'demo' }) {
  const [tab, setTab] = useState(initialTab)
  return (
    <>
      <PageHeader
        title="New investigation"
        description="Upload media for analysis. Files are validated by their actual bytes. In local mode nothing leaves your browser."
      />
      <div role="tablist" aria-label="Investigation source" className="inline-flex w-fit rounded-lg border border-border bg-card p-1">
        {(['upload', 'demo'] as const).map((t) => (
          <button
            key={t}
            role="tab"
            type="button"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cn('rounded-md px-4 py-1.5 text-sm font-medium transition-colors', tab === t ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}
          >
            {t === 'upload' ? 'Upload a file' : 'Demo scenarios'}
          </button>
        ))}
      </div>
      {tab === 'upload' ? <UploadForm /> : <DemoScenarios />}
    </>
  )
}

function UploadForm() {
  const router = useRouter()
  const settings = useSettings()
  const inputRef = useRef<HTMLInputElement>(null)
  const [validated, setValidated] = useState<ValidatedFile | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [options, setOptions] = useState<AnalysisOption[]>(['full'])
  const [trustedHash, setTrustedHash] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const liveAvailable = Boolean(settings.apiUrl) && settings.allowExternalProcessing
  const unsupportedInLiveMode =
    liveAvailable && validated !== null && validated.modality !== 'image' && validated.modality !== 'video'
  const hashValid = trustedHash === '' || /^[a-f0-9]{64}$/i.test(trustedHash.trim())

  async function accept(file: File | undefined) {
    if (!file) return
    setError(null)
    setValidated(null)
    try {
      setValidated(await validateFile(file, MAX_FILE_BYTES))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'File could not be read.')
    }
  }

  function toggle(id: AnalysisOption, checked: boolean) {
    if (id === 'full') return setOptions(checked ? ['full'] : [])
    setOptions((prev) => {
      const rest = prev.filter((o) => o !== 'full' && o !== id)
      return checked ? [...rest, id] : rest
    })
  }

  async function start() {
    if (!validated || options.length === 0 || !hashValid || unsupportedInLiveMode) return
    setError(null)
    setSubmitting(true)
    try {
      const id = liveAvailable
        ? await runLiveInvestigation(validated, options, settings.apiUrl, trustedHash || undefined)
        : await runLocalInvestigation(validated, options, trustedHash || undefined)
      router.push(`/investigation/${id}`)
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Could not complete the investigation.'
      setError(msg)
      toast.error(msg)
      setSubmitting(false)
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <Panel
        title="Media file"
        description={
          liveAvailable
            ? 'Live backend supports images (JPG, PNG, WEBP, BMP · up to 10 MB) and sampled-frame videos (MP4, MOV, WEBM · up to 50 MB).'
            : `Images (JPG, PNG, WEBP), video (MP4, WEBM), audio (MP3, WAV) and PDF · up to ${formatBytes(MAX_FILE_BYTES)}`
        }
      >
        {validated ? (
          <div className="flex items-center gap-4 rounded-lg border border-border p-4">
            <span className="flex size-10 items-center justify-center rounded-md bg-secondary">
              <FileUp className="size-5 text-muted-foreground" aria-hidden="true" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-sm font-medium">{validated.file.name}</span>
              <span className="text-xs text-muted-foreground">
                {formatBytes(validated.file.size)} · detected <span className="font-mono">{validated.detectedType}</span>
              </span>
              {!validated.extensionMatches && (
                <span className="text-xs font-medium text-warning-foreground">Extension does not match the file content — this will be reported.</span>
              )}
            </div>
            <button type="button" onClick={() => setValidated(null)} className="rounded-md p-2 hover:bg-secondary" aria-label="Remove file">
              <X className="size-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragging(false)
              void accept(e.dataTransfer.files[0])
            }}
            className={cn(
              'flex w-full flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-16 text-center transition-colors',
              dragging ? 'border-primary bg-lavender-soft' : 'border-border hover:border-lavender hover:bg-secondary/50',
            )}
          >
            <UploadCloud className="size-8 text-muted-foreground" aria-hidden="true" />
            <span className="text-sm font-medium">Drag &amp; drop a file, or click to browse</span>
            <span className="text-xs text-muted-foreground">Content is sniffed from magic bytes before analysis.</span>
          </button>
        )}
        <input ref={inputRef} type="file" accept={ACCEPT_ATTR} className="sr-only" onChange={(e) => void accept(e.target.files?.[0])} aria-label="Choose media file" />
        {error && (
          <p role="alert" className="mt-4 flex items-start gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
            <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {error}
          </p>
        )}
      </Panel>

      <div className="flex flex-col gap-6">
        <Panel title="Analysis options">
          <fieldset className="flex flex-col gap-3">
            <legend className="sr-only">Analysis options</legend>
            {OPTIONS.map((o) => {
              const checked = options.includes(o.id) || (o.id !== 'full' && options.includes('full'))
              return (
                <div key={o.id} className="flex items-start gap-3">
                  <Checkbox id={`opt-${o.id}`} checked={checked} disabled={o.id !== 'full' && options.includes('full')} onCheckedChange={(v) => toggle(o.id, v === true)} />
                  <Label htmlFor={`opt-${o.id}`} className="flex flex-col items-start gap-0.5 font-normal">
                    <span className="text-sm font-medium">{o.label}</span>
                    <span className="text-xs text-muted-foreground">{o.hint}</span>
                  </Label>
                </div>
              )
            })}
          </fieldset>
          <div className="mt-5 flex flex-col gap-2 border-t border-border pt-5">
            <Label htmlFor="trusted-hash" className="text-sm">Trusted SHA-256 (optional)</Label>
            <Input id="trusted-hash" value={trustedHash} onChange={(e) => setTrustedHash(e.target.value)} placeholder="Paste a publisher-supplied hash" className="font-mono text-xs" aria-invalid={!hashValid} />
            {!hashValid && <p className="text-xs text-destructive">Must be 64 hexadecimal characters.</p>}
          </div>
        </Panel>

        <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold">{liveAvailable ? 'LIVE MODE' : 'LOCAL MODE'}</span>
            <OriginBadge origin={liveAvailable ? 'external' : 'real'} />
          </div>
          <p
            className={cn(
              'rounded-lg border p-3 text-xs leading-relaxed',
              liveAvailable
                ? 'border-lavender bg-lavender-soft text-foreground'
                : 'border-warning/40 bg-warning/10 text-warning-foreground',
            )}
          >
            {liveAvailable
              ? 'LIVE MODE — Your uploaded image or video (sampled frames) will be sent to the configured FastAPI backend for AI analysis.'
              : 'LOCAL MODE — AI deepfake detection is unavailable. Only local file and metadata analysis will be performed.'}
          </p>
          {Boolean(settings.apiUrl) && (
            <div className="flex items-start gap-2.5 rounded-lg border border-border bg-secondary/40 p-3">
              <Checkbox
                id="allow-live-backend"
                checked={settings.allowExternalProcessing}
                onCheckedChange={(v) => settingsStore.set({ allowExternalProcessing: v === true })}
              />
              <Label htmlFor="allow-live-backend" className="flex flex-col items-start gap-0.5 text-xs font-normal leading-relaxed">
                <span className="font-medium text-foreground">Send uploaded media to FastAPI backend</span>
                <span className="text-muted-foreground">Also editable in Settings ({settings.apiUrl}).</span>
              </Label>
            </div>
          )}
          {unsupportedInLiveMode && (
            <p role="alert" className="text-xs text-destructive">
              Live backend analysis currently supports images (JPG, PNG, WEBP, BMP) and videos (MP4, MOV, WEBM) only.
            </p>
          )}
          <Button onClick={start} disabled={!validated || options.length === 0 || !hashValid || unsupportedInLiveMode || submitting} className="h-10">
            {submitting && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            {liveAvailable ? 'Start Live Investigation' : 'Run Local Analysis'}
          </Button>
        </div>
      </div>
    </div>
  )
}

function DemoScenarios() {
  const router = useRouter()
  return (
    <div className="flex flex-col gap-4">
      <p className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-warning-foreground">
        <FlaskConical className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        Demo scenarios replay predefined results from a controlled sample dataset. They are labelled DEMO ANALYSIS everywhere and are not produced by a real model.
      </p>
      <div className="grid gap-6 md:grid-cols-3">
        {SCENARIOS.map((s) => (
          <article key={s.id} className="flex flex-col overflow-hidden rounded-xl border border-border bg-card">
            <div className="relative aspect-video bg-muted">
              {s.modality === 'video' ? (
                <video src={s.previewUrl} muted loop autoPlay playsInline className="size-full object-cover" aria-label={`${s.title} preview`} />
              ) : (
                <Image src={s.previewUrl} alt={`${s.title} preview`} fill className="object-cover" sizes="(min-width: 768px) 33vw, 100vw" />
              )}
            </div>
            <div className="flex flex-1 flex-col gap-2 p-5">
              <OriginBadge origin="demo" className="w-fit" />
              <h3 className="font-semibold">{s.title}</h3>
              <p className="flex-1 text-sm leading-relaxed text-muted-foreground">{s.blurb}</p>
              <Button variant="outline" className="mt-2" onClick={() => router.push(`/investigation/${runDemoScenario(s.id)}`)}>
                Run demo
              </Button>
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
