'use client'

import Link from 'next/link'
import { FileAudio, FileImage, FileText, FileVideo, Trash2 } from 'lucide-react'
import { ClassificationBadge, ModeBadge } from '@/components/truvion/badges'
import { formatBytes, formatDate } from '@/lib/format'
import { investigationStore } from '@/lib/store'
import type { Investigation, Modality } from '@/lib/types'

export const MODALITY_ICON: Record<Modality, typeof FileImage> = {
  image: FileImage,
  video: FileVideo,
  audio: FileAudio,
  document: FileText,
}

export function InvestigationTable({ items, allowDelete }: { items: Investigation[]; allowDelete?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs text-muted-foreground">
            <th scope="col" className="py-2.5 pr-4 font-medium">Investigation</th>
            <th scope="col" className="py-2.5 pr-4 font-medium">Media type</th>
            <th scope="col" className="py-2.5 pr-4 font-medium">Result</th>
            <th scope="col" className="py-2.5 pr-4 font-medium">Status</th>
            <th scope="col" className="py-2.5 pr-4 font-medium">Created</th>
            {allowDelete && <th scope="col" className="py-2.5 font-medium"><span className="sr-only">Actions</span></th>}
          </tr>
        </thead>
        <tbody>
          {items.map((inv) => {
            const Icon = MODALITY_ICON[inv.modality]
            return (
              <tr key={inv.id} className="border-b border-border last:border-b-0 hover:bg-secondary/50">
                <td className="py-3 pr-4">
                  <Link href={`/investigation/${inv.id}`} className="flex items-center gap-3">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-secondary">
                      <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-medium hover:underline">{inv.filename}</span>
                      <span className="font-mono text-xs text-muted-foreground">{inv.id}</span>
                    </span>
                  </Link>
                </td>
                <td className="py-3 pr-4 capitalize text-muted-foreground">{inv.modality}</td>
                <td className="py-3 pr-4">
                  {inv.status === 'running' ? (
                    <span className="text-xs text-muted-foreground">Agents running…</span>
                  ) : inv.status === 'failed' && !inv.assessment ? (
                    <span className="text-xs text-destructive">Interrupted</span>
                  ) : inv.assessment?.backendOutcome ? (
                    <span className="flex flex-wrap items-center gap-1.5">
                      <ClassificationBadge value={inv.assessment.classification} />
                      <span className="text-xs text-muted-foreground">{inv.assessment.backendOutcome}</span>
                    </span>
                  ) : (
                    <ClassificationBadge value={inv.assessment?.classification} />
                  )}
                </td>
                <td className="py-3 pr-4 font-mono text-xs text-muted-foreground">{inv.backendStatus ?? inv.status}</td>
                <td className="py-3 pr-4 text-muted-foreground">{formatDate(inv.createdAt)}</td>
                {allowDelete && (
                  <td className="py-3 text-right">
                    <button
                      type="button"
                      onClick={() => investigationStore.remove(inv.id)}
                      className="rounded-md p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      aria-label={`Delete ${inv.filename}`}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
