import Image from 'next/image'
import { FlaskConical } from 'lucide-react'

const AGENTS = ['Metadata', 'Detection', 'Provenance', 'SourceTrace', 'Cross-Verify', 'Credibility', 'Report']

export function ScanVisual() {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[0_30px_80px_-40px_oklch(0.4_0.15_280/0.5)]">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <span className="font-mono text-foreground">TRV-261222-DEMO</span>
          <span aria-hidden="true">·</span>
          bridge-incident.jpg
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-warning/40 bg-warning/15 px-2 py-0.5 text-xs font-medium text-warning-foreground">
          <FlaskConical className="size-3" aria-hidden="true" />
          Demo visual
        </span>
      </div>
      <div className="grid md:grid-cols-[1fr_260px]">
        <div className="relative aspect-[3/2] bg-muted">
          <Image src="/demo/bridge-manipulated.jpg" alt="Sample bridge photo under forensic scan" fill className="object-cover" priority sizes="(min-width: 768px) 700px, 100vw" />
          <div className="grid-fade absolute inset-0 opacity-60" aria-hidden="true" />
          <div className="absolute inset-x-0 h-px bg-lavender shadow-[0_0_24px_4px_var(--lavender)] animate-scan" aria-hidden="true" />
          <div className="absolute rounded-sm border-2 border-destructive" style={{ left: '58%', top: '45%', width: '18%', height: '12%' }} aria-hidden="true">
            <span className="absolute -top-6 left-0 rounded bg-destructive px-1.5 py-0.5 text-[11px] font-medium text-destructive-foreground">Copy-move region</span>
          </div>
          <div className="absolute rounded-sm border-2 border-warning" style={{ left: '12%', top: '70%', width: '14%', height: '16%' }} aria-hidden="true">
            <span className="absolute -top-6 left-0 rounded bg-warning px-1.5 py-0.5 text-[11px] font-medium text-warning-foreground">Concealed area</span>
          </div>
        </div>
        <ol className="flex flex-col gap-1 border-t border-border p-4 md:border-t-0 md:border-l" aria-label="Agent pipeline">
          {AGENTS.map((a, i) => (
            <li key={a} className="flex items-center justify-between rounded-md px-2 py-1.5 text-sm">
              <span className="flex items-center gap-2">
                <span
                  className="size-2 rounded-full bg-success animate-pulse"
                  style={{ animationDelay: `${i * 180}ms` }}
                  aria-hidden="true"
                />
                {a}
              </span>
              <span className="font-mono text-xs text-muted-foreground">agent</span>
            </li>
          ))}
          <li className="mt-2 rounded-lg bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive">LIKELY MANIPULATED</li>
        </ol>
      </div>
    </div>
  )
}
