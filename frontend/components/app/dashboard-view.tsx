'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { FilePlus2, FolderSearch, Loader2, ShieldAlert } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { EmptyState, PageHeader, Panel } from '@/components/truvion/page'
import { fetchInvestigationsHistory } from '@/lib/orchestrator'
import { useSettings } from '@/lib/store'
import type { Investigation } from '@/lib/types'
import { cn } from '@/lib/utils'
import { InvestigationTable } from './investigation-table'

export function DashboardView() {
  const settings = useSettings()
  const [items, setItems] = useState<Investigation[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    async function loadRecent() {
      if (!settings.apiUrl) {
        if (active) setLoading(false)
        return
      }
      setLoading(true)
      setError(null)
      try {
        const rows = await fetchInvestigationsHistory(settings.apiUrl, 20)
        if (active) setItems(rows)
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'Unable to load recent investigations.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadRecent()
    return () => {
      active = false
    }
  }, [settings.apiUrl])

  const completed = items.filter((i) => i.status === 'completed')
  const flagged = completed.filter((i) => ['SUSPICIOUS', 'LIKELY MANIPULATED'].includes(i.assessment?.classification ?? ''))
  const running = items.filter((i) => i.status === 'running').length
  const verified = completed.filter((i) => ['VERIFIED PROVENANCE', 'LIKELY AUTHENTIC'].includes(i.assessment?.classification ?? ''))

  const stats = [
    { label: 'Persisted investigations', value: items.length },
    { label: 'Agents currently running', value: running },
    { label: 'Flagged for review', value: flagged.length },
    { label: 'Likely authentic', value: verified.length },
  ]

  return (
    <>
      <PageHeader
        title="Overview"
        description="Persisted investigations from the TruVion backend."
        actions={
          <Link href="/investigate" className={cn(buttonVariants(), 'h-9')}>
            <FilePlus2 className="size-4" aria-hidden="true" />
            New investigation
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="flex flex-col gap-1 bg-card p-5">
            <span className="font-heading text-3xl font-semibold">{s.value}</span>
            <span className="text-xs text-muted-foreground">{s.label}</span>
          </div>
        ))}
      </div>

      <Panel title="Recent investigations" actions={<Link href="/history" className="text-xs font-medium text-muted-foreground hover:text-foreground">View all</Link>}>
        {loading ? (
          <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading recent investigations…
          </div>
        ) : error ? (
          <p role="alert" className="flex items-center gap-2 rounded-lg bg-destructive/10 p-4 text-sm text-destructive">
            <ShieldAlert className="size-4 shrink-0" aria-hidden="true" /> {error}
          </p>
        ) : items.length === 0 ? (
          <EmptyState
            icon={FolderSearch}
            title="No investigations yet"
            description="Upload an image or video for analysis, or run one of the labelled demo scenarios."
            action={
              <div className="flex gap-2">
                <Link href="/investigate" className={cn(buttonVariants({ size: 'sm' }))}>Upload a file</Link>
                <Link href="/investigate?tab=demo" className={cn(buttonVariants({ size: 'sm', variant: 'outline' }))}>Try a demo</Link>
              </div>
            }
          />
        ) : (
          <InvestigationTable items={items.slice(0, 6)} />
        )}
      </Panel>
    </>
  )
}
