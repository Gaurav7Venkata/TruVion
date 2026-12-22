'use client'

import Link from 'next/link'
import { Search } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { EmptyState, PageHeader, Panel } from '@/components/truvion/page'
import { SourceList } from '@/components/investigation/evidence'
import { useInvestigations, useSettings } from '@/lib/store'
import { cn } from '@/lib/utils'

export function SourceTraceView() {
  const items = useInvestigations()
  const settings = useSettings()
  const withSources = items.filter((i) => i.sources.length > 0)

  return (
    <>
      <PageHeader
        title="SourceTrace"
        description="Earlier appearances of investigated media, ordered by publication date with credibility context."
      />
      {!settings.apiUrl && (
        <p className="rounded-lg border border-border bg-card p-4 text-sm leading-relaxed text-muted-foreground">
          <span className="font-semibold text-foreground">Search provider not connected. </span>
          Reverse image search and web discovery run on the Truvion backend. Until it is configured in{' '}
          <Link href="/settings" className="font-medium text-foreground underline">Settings</Link>, only demo scenarios include sources.
        </p>
      )}
      {withSources.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No sources traced yet"
          description="Run an investigation with source discovery enabled, or try a demo scenario to see SourceTrace in action."
          action={<Link href="/investigate?tab=demo" className={cn(buttonVariants({ size: 'sm' }))}>Try a demo</Link>}
        />
      ) : (
        withSources.map((inv) => (
          <Panel
            key={inv.id}
            title={inv.filename}
            description={`${inv.sources.length} source${inv.sources.length === 1 ? '' : 's'} · ${inv.id}`}
            actions={<Link href={`/investigation/${inv.id}`} className="text-xs font-medium text-muted-foreground hover:text-foreground">Open investigation</Link>}
          >
            <SourceList sources={inv.sources} investigationMode={inv.mode} />
          </Panel>
        ))
      )}
    </>
  )
}
