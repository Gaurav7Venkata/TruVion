'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowLeft, Copy, FileDown, FileJson, FileQuestion, Loader2, ShieldAlert, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Button, buttonVariants } from '@/components/ui/button'
import { ModeBadge } from '@/components/truvion/badges'
import { EmptyState, Panel } from '@/components/truvion/page'
import { formatBytes, formatDate } from '@/lib/format'
import { fetchInvestigationById } from '@/lib/orchestrator'
import { downloadJson, downloadPdf, reportSummary } from '@/lib/report'
import { useInvestigation, useSettings } from '@/lib/store'
import type { Investigation } from '@/lib/types'
import { cn } from '@/lib/utils'
import { AgentPipeline } from './agent-pipeline'
import { AssessmentDetails, AssessmentHeader, DimensionGrid } from './assessment'
import { ComparisonViewer, KeyframeStrip, MediaPreview, MetadataList, SourceList } from './evidence'

const TABS = ['Overview', 'Forensics', 'SourceTrace', 'Comparison'] as const
type Tab = (typeof TABS)[number]

export function InvestigationView({ id }: { id: string }) {
  const sessionInv = useInvestigation(id)
  const settings = useSettings()
  const [remoteInv, setRemoteInv] = useState<Investigation | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('Overview')

  useEffect(() => {
    if (sessionInv) return
    if (!settings.apiUrl) return
    let active = true
    setLoading(true)
    setError(null)
    void fetchInvestigationById(settings.apiUrl, id)
      .then((res) => {
        if (active) setRemoteInv(res)
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : 'Unable to load investigation.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [id, sessionInv, settings.apiUrl])

  const inv = sessionInv ?? remoteInv

  if (loading && !inv) {
    return (
      <div className="flex items-center gap-2 py-12 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading investigation report…
      </div>
    )
  }

  if (error && !inv) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="Unable to load investigation"
        description={error}
        action={<Link href="/history" className={cn(buttonVariants({ size: 'sm' }))}>Back to history</Link>}
      />
    )
  }

  if (!inv) {
    return (
      <EmptyState
        icon={FileQuestion}
        title="Investigation not found"
        description="It may have been deleted or does not exist in the database."
        action={<Link href="/history" className={cn(buttonVariants({ size: 'sm' }))}>Back to history</Link>}
      />
    )
  }

  const running = inv.status === 'running'

  return (
    <>
      <div className="flex flex-col gap-4">
        <Link href="/history" className="inline-flex w-fit items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-3" aria-hidden="true" /> All investigations
        </Link>
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <ModeBadge mode={inv.mode} />
              <span className="font-mono text-xs text-muted-foreground">{inv.id}</span>
            </div>
            <h1 className="truncate font-heading text-2xl font-semibold tracking-tight md:text-3xl">{inv.filename}</h1>
            <p className="text-sm text-muted-foreground">
              {inv.mimeType} · {formatBytes(inv.size)} · started {formatDate(inv.createdAt)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" disabled={running} onClick={() => { void navigator.clipboard.writeText(reportSummary(inv)); toast.success('Summary copied') }}>
              <Copy className="size-4" aria-hidden="true" /> Copy summary
            </Button>
            <Button variant="outline" size="sm" disabled={running} onClick={() => downloadJson(inv)}>
              <FileJson className="size-4" aria-hidden="true" /> JSON
            </Button>
            <Button size="sm" disabled={running} onClick={() => void downloadPdf(inv)}>
              <FileDown className="size-4" aria-hidden="true" /> PDF report
            </Button>
          </div>
        </div>
      </div>

      {inv.mode === 'demo' && (
        <p className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-warning-foreground">
          DEMO ANALYSIS — these results come from a controlled sample dataset and do not reflect a real model run.
        </p>
      )}

      <div role="tablist" aria-label="Investigation sections" className="flex gap-1 overflow-x-auto border-b border-border">
        {TABS.map((t) => (
          <button
            key={t}
            role="tab"
            type="button"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cn('-mb-px border-b-2 px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors', tab === t ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground')}
          >
            {t}
            {t === 'SourceTrace' && inv.sources.length > 0 && <span className="ml-1.5 text-xs text-muted-foreground">{inv.sources.length}</span>}
          </button>
        ))}
      </div>

      {tab === 'Overview' && (
        <div className="flex flex-col gap-6">
          {inv.assessment ? (
            <>
              <AssessmentHeader a={inv.assessment} />
              <DimensionGrid a={inv.assessment} />
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground">
              {running ? 'Agents are working. The assessment appears once the Reasoning Agent finishes.' : 'No assessment was produced.'}
            </div>
          )}
          <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
            <Panel title="Media">
              <MediaPreview inv={inv} />
            </Panel>
            <Panel title="Agent pipeline" description="Expand an agent to see its findings and their data origin.">
              <AgentPipeline agents={inv.agents} />
            </Panel>
          </div>
          {inv.assessment && (
            <Panel title="Reasoning">
              <AssessmentDetails a={inv.assessment} />
            </Panel>
          )}
          {inv.assessment && (
            <Link href={`/assistant?investigation=${inv.id}`} className="flex items-center gap-3 rounded-xl border border-border bg-lavender-soft p-5 hover:border-lavender">
              <Sparkles className="size-5 text-primary" aria-hidden="true" />
              <span className="flex flex-col">
                <span className="text-sm font-semibold">Ask Truvion Intelligence about this investigation</span>
                <span className="text-xs text-muted-foreground">Answers are grounded in this report and say when evidence is missing.</span>
              </span>
            </Link>
          )}
        </div>
      )}

      {tab === 'Forensics' && (
        <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
          <Panel title="File metadata & provenance">
            <MetadataList inv={inv} />
          </Panel>
          <div className="flex flex-col gap-6">
            <Panel title="Inspected media">
              <MediaPreview inv={inv} />
            </Panel>
            {inv.keyframes && inv.keyframes.length > 0 && (
              <Panel title="Keyframe consistency" description="Uploaded frame (left) against the nearest reference frame (right).">
                <KeyframeStrip frames={inv.keyframes} />
              </Panel>
            )}
          </div>
        </div>
      )}

      {tab === 'SourceTrace' && (
        <Panel title="Source timeline" description="Earlier appearances ordered by publication date, with credibility context.">
          <SourceList sources={inv.sources} investigationMode={inv.mode} />
        </Panel>
      )}

      {tab === 'Comparison' && (
        <div className="flex flex-col gap-6">
          <Panel title="Visual comparison" description="Drag the wipe to compare the upload with the closest reference. Highlighted regions mark detected differences.">
            <ComparisonViewer inv={inv} />
          </Panel>
          {inv.keyframes && inv.keyframes.length > 0 && (
            <Panel title="Frame-by-frame">
              <KeyframeStrip frames={inv.keyframes} />
            </Panel>
          )}
        </div>
      )}
    </>
  )
}
