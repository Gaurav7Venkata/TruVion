'use client'

import Link from 'next/link'
import { useState } from 'react'
import { History, Search } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { EmptyState, PageHeader, Panel } from '@/components/truvion/page'
import { useInvestigations, useSettings } from '@/lib/store'
import type { InvestigationMode, Modality } from '@/lib/types'
import { cn } from '@/lib/utils'
import { InvestigationTable } from './investigation-table'

export function HistoryView() {
  const items = useInvestigations()
  const settings = useSettings()
  const [query, setQuery] = useState('')
  const [modality, setModality] = useState<Modality | 'all'>('all')
  const [mode, setMode] = useState<InvestigationMode | 'all'>('all')

  const q = query.trim().toLowerCase()
  const filtered = items.filter(
    (i) =>
      (modality === 'all' || i.modality === modality) &&
      (mode === 'all' || i.mode === mode) &&
      (!q || i.filename.toLowerCase().includes(q) || i.id.toLowerCase().includes(q) || i.metadata?.sha256.startsWith(q)),
  )

  return (
    <>
      <PageHeader
        title="Investigation history"
        description={`Stored in this browser only and removed automatically after ${settings.retentionHours} hours. Media bytes are never stored.`}
      />
      <Panel title={`${filtered.length} of ${items.length} investigations`}>
        <div className="mb-4 flex flex-col gap-3 md:flex-row">
          <div className="relative flex-1">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search filename, ID or SHA-256 prefix" className="pl-9" aria-label="Search investigations" />
          </div>
          <select value={modality} onChange={(e) => setModality(e.target.value as Modality | 'all')} className="h-9 rounded-md border border-input bg-card px-3 text-sm" aria-label="Filter by media type">
            <option value="all">All media</option>
            <option value="image">Images</option>
            <option value="video">Video</option>
            <option value="audio">Audio</option>
            <option value="document">Documents</option>
          </select>
          <select value={mode} onChange={(e) => setMode(e.target.value as InvestigationMode | 'all')} className="h-9 rounded-md border border-input bg-card px-3 text-sm" aria-label="Filter by mode">
            <option value="all">All modes</option>
            <option value="local">Local</option>
            <option value="live">Live</option>
            <option value="demo">Demo</option>
          </select>
        </div>
        {filtered.length === 0 ? (
          <EmptyState
            icon={History}
            title={items.length === 0 ? 'No investigations yet' : 'No matches'}
            description={items.length === 0 ? 'Investigations you run appear here.' : 'Try a different search or filter.'}
            action={items.length === 0 ? <Link href="/investigate" className={cn(buttonVariants({ size: 'sm' }))}>Start one</Link> : undefined}
          />
        ) : (
          <InvestigationTable items={filtered} allowDelete />
        )}
      </Panel>
    </>
  )
}
