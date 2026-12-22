'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { History, Loader2, Search, ShieldAlert } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { EmptyState, PageHeader, Panel } from '@/components/truvion/page'
import { fetchInvestigationsHistory } from '@/lib/orchestrator'
import { useSettings } from '@/lib/store'
import type { Investigation, InvestigationMode, Modality } from '@/lib/types'
import { cn } from '@/lib/utils'
import { InvestigationTable } from './investigation-table'

export function HistoryView() {
  const settings = useSettings()
  const [items, setItems] = useState<Investigation[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [modality, setModality] = useState<Modality | 'all'>('all')
  const [mode, setMode] = useState<InvestigationMode | 'all'>('all')

  useEffect(() => {
    let active = true
    async function loadHistory() {
      if (!settings.apiUrl) {
        if (active) {
          setError('Backend API URL is not configured.')
          setLoading(false)
        }
        return
      }
      setLoading(true)
      setError(null)
      try {
        const rows = await fetchInvestigationsHistory(settings.apiUrl, 20)
        if (active) setItems(rows)
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'Unable to load investigation history.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadHistory()
    return () => {
      active = false
    }
  }, [settings.apiUrl])

  const q = query.trim().toLowerCase()
  const filtered = items.filter(
    (i) =>
      (modality === 'all' || i.modality === modality) &&
      (mode === 'all' || i.mode === mode) &&
      (!q || i.filename.toLowerCase().includes(q) || i.id.toLowerCase().includes(q)),
  )

  return (
    <>
      <PageHeader
        title="Investigation history"
        description="Persisted investigation reports stored in Supabase via the FastAPI backend. Original media files are never stored."
      />
      <Panel title={loading ? 'Loading investigations…' : `${filtered.length} of ${items.length} investigations`}>
        <div className="mb-4 flex flex-col gap-3 md:flex-row">
          <div className="relative flex-1">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search filename or investigation ID" className="pl-9" aria-label="Search investigations" />
          </div>
          <select value={modality} onChange={(e) => setModality(e.target.value as Modality | 'all')} className="h-9 rounded-md border border-input bg-card px-3 text-sm" aria-label="Filter by media type">
            <option value="all">All media</option>
            <option value="image">Images</option>
            <option value="video">Video</option>
          </select>
          <select value={mode} onChange={(e) => setMode(e.target.value as InvestigationMode | 'all')} className="h-9 rounded-md border border-input bg-card px-3 text-sm" aria-label="Filter by mode">
            <option value="all">All modes</option>
            <option value="live">Live</option>
          </select>
        </div>
        {loading ? (
          <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading persisted investigations…
          </div>
        ) : error ? (
          <p role="alert" className="flex items-center gap-2 rounded-lg bg-destructive/10 p-4 text-sm text-destructive">
            <ShieldAlert className="size-4 shrink-0" aria-hidden="true" /> {error}
          </p>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={History}
            title={items.length === 0 ? 'No investigations yet' : 'No matches'}
            description={items.length === 0 ? 'Completed image and video analyses appear here.' : 'Try a different search or filter.'}
            action={items.length === 0 ? <Link href="/investigate" className={cn(buttonVariants({ size: 'sm' }))}>Start one</Link> : undefined}
          />
        ) : (
          <InvestigationTable items={filtered} />
        )}
      </Panel>
    </>
  )
}
