import { AlertTriangle, CheckCircle2, CircleDashed, FlaskConical, HelpCircle, Loader2, PlugZap, ShieldCheck, ShieldX, Cpu, Globe, XCircle, MinusCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { AgentStatus, Classification, CredibilityTier, DataOrigin, InvestigationMode } from '@/lib/types'

const base = 'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap'

export function OriginBadge({ origin, className }: { origin: DataOrigin; className?: string }) {
  const map = {
    real: { label: 'Computed from file', icon: Cpu, cls: 'border-success/30 bg-success/10 text-success' },
    external: { label: 'External model', icon: Globe, cls: 'border-lavender/40 bg-lavender-soft text-primary' },
    demo: { label: 'Demo data', icon: FlaskConical, cls: 'border-warning/40 bg-warning/15 text-warning-foreground' },
    'not-configured': { label: 'Not configured', icon: PlugZap, cls: 'border-border bg-muted text-muted-foreground' },
  }[origin]
  const Icon = map.icon
  return (
    <span className={cn(base, map.cls, className)}>
      <Icon className="size-3" aria-hidden="true" />
      {map.label}
    </span>
  )
}

export function ModeBadge({ mode, className }: { mode: InvestigationMode; className?: string }) {
  const map = {
    local: { label: 'Local analysis', cls: 'border-border bg-secondary text-secondary-foreground' },
    live: { label: 'Live analysis', cls: 'border-success/30 bg-success/10 text-success' },
    demo: { label: 'Demo analysis', cls: 'border-warning/40 bg-warning/15 text-warning-foreground' },
  }[mode]
  return <span className={cn(base, map.cls, className)}>{map.label}</span>
}

export const CLASSIFICATION_STYLE: Record<Classification, { cls: string; icon: typeof ShieldCheck; tone: string }> = {
  'VERIFIED PROVENANCE': { cls: 'border-success/30 bg-success/10 text-success', icon: ShieldCheck, tone: 'bg-success' },
  'LIKELY AUTHENTIC': { cls: 'border-success/30 bg-success/10 text-success', icon: CheckCircle2, tone: 'bg-success' },
  SUSPICIOUS: { cls: 'border-warning/40 bg-warning/15 text-warning-foreground', icon: AlertTriangle, tone: 'bg-warning' },
  'LIKELY MANIPULATED': { cls: 'border-destructive/30 bg-destructive/10 text-destructive', icon: ShieldX, tone: 'bg-destructive' },
  INCONCLUSIVE: { cls: 'border-border bg-muted text-muted-foreground', icon: HelpCircle, tone: 'bg-muted-foreground' },
}

export function ClassificationBadge({ value, className }: { value?: Classification; className?: string }) {
  if (!value) return <span className={cn(base, 'border-border bg-muted text-muted-foreground', className)}>Pending</span>
  const s = CLASSIFICATION_STYLE[value]
  const Icon = s.icon
  return (
    <span className={cn(base, s.cls, className)}>
      <Icon className="size-3" aria-hidden="true" />
      {value}
    </span>
  )
}

export function AgentStatusBadge({ status }: { status: AgentStatus }) {
  const map = {
    queued: { label: 'Queued', icon: CircleDashed, cls: 'border-border bg-muted text-muted-foreground', spin: false },
    running: { label: 'Running', icon: Loader2, cls: 'border-lavender/40 bg-lavender-soft text-primary', spin: true },
    completed: { label: 'Completed', icon: CheckCircle2, cls: 'border-success/30 bg-success/10 text-success', spin: false },
    skipped: { label: 'Skipped', icon: MinusCircle, cls: 'border-border bg-secondary text-muted-foreground', spin: false },
    failed: { label: 'Failed', icon: XCircle, cls: 'border-destructive/30 bg-destructive/10 text-destructive', spin: false },
  }[status]
  const Icon = map.icon
  return (
    <span className={cn(base, map.cls)}>
      <Icon className={cn('size-3', map.spin && 'animate-spin')} aria-hidden="true" />
      {map.label}
    </span>
  )
}

export function CredibilityBadge({ tier }: { tier: CredibilityTier }) {
  const map = {
    official: { label: 'Official source', cls: 'border-success/30 bg-success/10 text-success' },
    established: { label: 'Established publisher', cls: 'border-lavender/40 bg-lavender-soft text-primary' },
    unknown: { label: 'Unknown publisher', cls: 'border-border bg-muted text-muted-foreground' },
    low: { label: 'Low credibility', cls: 'border-destructive/30 bg-destructive/10 text-destructive' },
  }[tier]
  return <span className={cn(base, map.cls)}>{map.label}</span>
}
