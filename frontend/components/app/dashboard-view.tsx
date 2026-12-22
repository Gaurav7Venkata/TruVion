'use client'

import Link from 'next/link'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { FilePlus2, FolderSearch } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { OriginBadge } from '@/components/truvion/badges'
import { EmptyState, PageHeader, Panel } from '@/components/truvion/page'
import { DEMO_ACTIVITY, DEMO_CONTENT_MIX } from '@/lib/demo-data'
import { useInvestigations } from '@/lib/store'
import { cn } from '@/lib/utils'
import { InvestigationTable } from './investigation-table'

const activityConfig = {
  investigations: { label: 'Investigations', color: 'var(--primary)' },
  flagged: { label: 'Flagged', color: 'var(--lavender)' },
} satisfies ChartConfig

export function DashboardView() {
  const items = useInvestigations()
  const completed = items.filter((i) => i.status === 'completed')
  const flagged = completed.filter((i) => ['SUSPICIOUS', 'LIKELY MANIPULATED'].includes(i.assessment?.classification ?? ''))
  const running = items.filter((i) => i.status === 'running').length
  const verified = completed.filter((i) => ['VERIFIED PROVENANCE', 'LIKELY AUTHENTIC'].includes(i.assessment?.classification ?? ''))

  const stats = [
    { label: 'Investigations this session', value: items.length },
    { label: 'Agents currently running', value: running },
    { label: 'Flagged for manipulation', value: flagged.length },
    { label: 'Authentic or verified', value: verified.length },
  ]

  return (
    <>
      <PageHeader
        title="Overview"
        description="Your investigations from this browser session. Charts below the fold use labelled sample data until the backend is connected."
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
        {items.length === 0 ? (
          <EmptyState
            icon={FolderSearch}
            title="No investigations yet"
            description="Upload a file for real local analysis, or run one of the labelled demo scenarios."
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

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Panel title="Weekly verification activity" actions={<OriginBadge origin="demo" />} description="Illustrative sample — not your data.">
          <ChartContainer config={activityConfig} className="h-64 w-full">
            <BarChart data={DEMO_ACTIVITY} margin={{ left: -20 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="day" tickLine={false} axisLine={false} />
              <YAxis tickLine={false} axisLine={false} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="investigations" fill="var(--color-investigations)" radius={4} />
              <Bar dataKey="flagged" fill="var(--color-flagged)" radius={4} />
            </BarChart>
          </ChartContainer>
        </Panel>
        <Panel title="Content mix" actions={<OriginBadge origin="demo" />} description="Share of investigations by modality.">
          <ul className="flex flex-col gap-4">
            {DEMO_CONTENT_MIX.map((m) => (
              <li key={m.type} className="flex flex-col gap-1.5">
                <div className="flex justify-between text-sm">
                  <span>{m.type}</span>
                  <span className="font-mono text-xs text-muted-foreground">{m.value}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-secondary">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${m.value}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  )
}
