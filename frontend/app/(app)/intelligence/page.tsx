import type { Metadata } from 'next'
import { CredibilityBadge, OriginBadge } from '@/components/truvion/badges'
import { PageHeader, Panel } from '@/components/truvion/page'
import { SAMPLE_INDICATORS, SAMPLE_PATTERNS, SAMPLE_SOURCE_ALERTS } from '@/lib/demo-data'

export const metadata: Metadata = { title: 'Threat Intelligence' }

export default function IntelligencePage() {
  const maxIndicator = Math.max(...SAMPLE_INDICATORS.map((i) => i.count))
  return (
    <>
      <PageHeader
        title="Threat intelligence"
        description="Aggregate manipulation patterns across investigations. This view uses a labelled sample dataset until the backend aggregates real investigations."
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Manipulation patterns" actions={<OriginBadge origin="demo" />}>
          <ul className="flex flex-col">
            {SAMPLE_PATTERNS.map((p) => (
              <li key={p.name} className="flex items-center justify-between gap-4 border-b border-border py-3 last:border-b-0">
                <span className="text-sm">{p.name}</span>
                <span className="flex shrink-0 items-center gap-3 text-xs">
                  <span className={p.trend === 'Rising' ? 'font-medium text-destructive' : 'text-muted-foreground'}>{p.trend}</span>
                  <span className="w-10 text-right font-mono">{p.share}%</span>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Frequent indicators" actions={<OriginBadge origin="demo" />}>
          <ul className="flex flex-col gap-4">
            {SAMPLE_INDICATORS.map((i) => (
              <li key={i.name} className="flex flex-col gap-1.5">
                <div className="flex justify-between text-sm">
                  <span>{i.name}</span>
                  <span className="font-mono text-xs text-muted-foreground">{i.count}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-secondary">
                  <div className="h-full rounded-full bg-lavender" style={{ width: `${(i.count / maxIndicator) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      <Panel title="Source watchlist" actions={<OriginBadge origin="demo" />} description="Publishers that recur in investigations, with their credibility tier.">
        <ul className="grid gap-4 md:grid-cols-3">
          {SAMPLE_SOURCE_ALERTS.map((s) => (
            <li key={s.publisher} className="flex flex-col gap-2 rounded-lg border border-border p-4">
              <CredibilityBadge tier={s.level} />
              <span className="text-sm font-semibold">{s.publisher}</span>
              <span className="text-xs leading-relaxed text-muted-foreground">{s.note}</span>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  )
}
