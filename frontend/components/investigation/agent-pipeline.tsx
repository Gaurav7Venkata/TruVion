'use client'

import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { AgentStatusBadge, OriginBadge } from '@/components/truvion/badges'
import { formatMs } from '@/lib/format'
import type { AgentRun, Finding } from '@/lib/types'
import { cn } from '@/lib/utils'

const SEVERITY_DOT: Record<NonNullable<Finding['severity']>, string> = {
  ok: 'bg-success',
  info: 'bg-lavender',
  warning: 'bg-warning',
  critical: 'bg-destructive',
}

export function FindingList({ findings }: { findings: Finding[] }) {
  return (
    <ul className="flex flex-col">
      {findings.map((f, i) => (
        <li key={i} className="flex flex-col gap-1 border-b border-border py-2.5 last:border-b-0 sm:flex-row sm:items-start sm:gap-4">
          <span className="flex shrink-0 items-center gap-2 text-xs font-medium text-muted-foreground sm:w-48">
            <span className={cn('size-1.5 rounded-full', SEVERITY_DOT[f.severity ?? 'info'])} aria-hidden="true" />
            {f.label}
          </span>
          <span className="flex-1 text-sm leading-relaxed break-words">{f.value}</span>
          <OriginBadge origin={f.origin} className="w-fit" />
        </li>
      ))}
    </ul>
  )
}

export function AgentPipeline({ agents }: { agents: AgentRun[] }) {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <ol className="flex flex-col divide-y divide-border">
      {agents.map((a) => {
        const expanded = open === a.id
        return (
          <li key={a.id} className="flex flex-col">
            <button
              type="button"
              onClick={() => setOpen(expanded ? null : a.id)}
              aria-expanded={expanded}
              className="flex items-center gap-4 py-3 text-left"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold">{a.name}</span>
                  <AgentStatusBadge status={a.status} />
                </div>
                <span className="truncate text-xs text-muted-foreground">{a.error ?? a.activity}</span>
                {a.status === 'running' && (
                  <div className="h-1 w-full max-w-xs overflow-hidden rounded-full bg-secondary">
                    <div className="h-full rounded-full bg-lavender transition-all duration-500" style={{ width: `${a.progress}%` }} />
                  </div>
                )}
              </div>
              <span className="hidden font-mono text-xs text-muted-foreground sm:block">{formatMs(a.startedAt, a.finishedAt)}</span>
              <ChevronDown className={cn('size-4 text-muted-foreground transition-transform', expanded && 'rotate-180')} aria-hidden="true" />
            </button>
            {expanded && (
              <div className="mb-3 rounded-lg bg-secondary/50 px-4 py-2">
                {a.model && <p className="py-2 text-xs text-muted-foreground">Model: <span className="font-mono text-foreground">{a.model}</span></p>}
                {a.findings.length > 0 ? (
                  <FindingList findings={a.findings} />
                ) : (
                  <p className="py-2 text-xs text-muted-foreground">No findings recorded{a.status === 'skipped' ? ' — agent was skipped.' : '.'}</p>
                )}
              </div>
            )}
          </li>
        )
      })}
    </ol>
  )
}
