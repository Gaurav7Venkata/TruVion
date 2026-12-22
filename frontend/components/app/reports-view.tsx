'use client'

import Link from 'next/link'
import { FileDown, FileJson, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ClassificationBadge, ModeBadge } from '@/components/truvion/badges'
import { EmptyState, PageHeader } from '@/components/truvion/page'
import { formatDate } from '@/lib/format'
import { downloadJson, downloadPdf } from '@/lib/report'
import { useInvestigations } from '@/lib/store'

export function ReportsView() {
  const reports = useInvestigations().filter((i) => i.assessment)
  return (
    <>
      <PageHeader
        title="Verification reports"
        description="Exportable records of each completed investigation. Every value in a report carries its data origin."
      />
      {reports.length === 0 ? (
        <EmptyState icon={FileText} title="No reports yet" description="Reports are generated when an investigation completes." />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {reports.map((inv) => (
            <li key={inv.id} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5">
              <div className="flex flex-wrap items-center gap-2">
                <ModeBadge mode={inv.mode} />
                <ClassificationBadge value={inv.assessment?.classification} />
              </div>
              <Link href={`/investigation/${inv.id}`} className="truncate font-semibold hover:underline">{inv.filename}</Link>
              <p className="line-clamp-3 flex-1 text-sm leading-relaxed text-muted-foreground">{inv.assessment?.summary}</p>
              <p className="font-mono text-xs text-muted-foreground">{inv.id} · {formatDate(inv.createdAt)}</p>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => downloadJson(inv)}>
                  <FileJson className="size-4" aria-hidden="true" /> JSON
                </Button>
                <Button size="sm" onClick={() => void downloadPdf(inv)}>
                  <FileDown className="size-4" aria-hidden="true" /> PDF
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
