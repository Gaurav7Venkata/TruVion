import { CLASSIFICATION_STYLE, OriginBadge } from '@/components/truvion/badges'
import type { Assessment, ScoreDimension } from '@/lib/types'
import { cn } from '@/lib/utils'

function Dimension({ d }: { d: ScoreDimension }) {
  return (
    <div className="flex flex-col gap-2 bg-card p-4">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{d.label}</span>
        <OriginBadge origin={d.origin} />
      </div>
      <span className="font-heading text-2xl font-semibold">{d.display}</span>
      {d.value !== null && (
        <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
          <div className="h-full rounded-full bg-primary" style={{ width: `${Math.round(d.value * 100)}%` }} />
        </div>
      )}
      <p className="text-xs leading-relaxed text-muted-foreground">{d.note}</p>
    </div>
  )
}

export function AssessmentHeader({ a }: { a: Assessment }) {
  const style = CLASSIFICATION_STYLE[a.classification]
  const Icon = style.icon
  return (
    <div className={cn('flex flex-col gap-3 rounded-xl border p-5', style.cls)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon className="size-5" aria-hidden="true" />
          <span className="font-heading text-lg font-bold tracking-tight">
            {a.backendOutcome ?? a.classification}
          </span>
        </div>
        {a.backendOutcome && (
          <span className="rounded-md bg-background/70 px-2 py-0.5 font-mono text-xs text-muted-foreground">
            {a.classification}
          </span>
        )}
      </div>
      <p className="text-sm leading-relaxed text-foreground text-pretty">{a.summary}</p>
      {a.confidenceNote && (
        <p className="text-xs leading-relaxed text-muted-foreground">{a.confidenceNote}</p>
      )}
    </div>
  )
}

export function DimensionGrid({ a }: { a: Assessment }) {
  const dims = Object.values(a.dimensions).filter((d): d is ScoreDimension => Boolean(d))
  const colsClass =
    dims.length <= 3
      ? 'xl:grid-cols-3'
      : dims.length === 4
        ? 'xl:grid-cols-4'
        : dims.length === 5
          ? 'xl:grid-cols-5'
          : 'xl:grid-cols-3'
  return (
    <div
      className={cn(
        'grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2',
        colsClass,
      )}
    >
      {dims.map((d) => (
        <Dimension key={d.label} d={d} />
      ))}
    </div>
  )
}

function List({ title, items, tone }: { title: string; items: string[]; tone: string }) {
  if (items.length === 0) return null
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      <ul className="flex flex-col gap-2">
        {items.map((it, i) => (
          <li key={i} className="flex gap-2 text-sm leading-relaxed">
            <span className={cn('mt-2 size-1.5 shrink-0 rounded-full', tone)} aria-hidden="true" />
            {it}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function AssessmentDetails({ a }: { a: Assessment }) {
  return (
    <div className="grid gap-8 md:grid-cols-2">
      <List title="Observed evidence" items={a.evidence} tone="bg-success" />
      <List title="Limitations" items={a.limitations ?? []} tone="bg-warning" />
      <List title="Conflicting signals" items={a.conflicts} tone="bg-warning" />
      <List title="Unresolved questions" items={a.unresolved} tone="bg-muted-foreground" />
      <List title="Recommended next steps" items={a.nextSteps} tone="bg-lavender" />
      <p className="rounded-lg bg-secondary p-4 text-xs leading-relaxed text-muted-foreground md:col-span-2">
        <span className="font-semibold text-foreground">Methodology. </span>
        {a.methodology}
      </p>
    </div>
  )
}
