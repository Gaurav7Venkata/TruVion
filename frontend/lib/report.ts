'use client'

import { formatBytes, formatDate } from './format'
import type { DataOrigin, Investigation } from './types'

export const ORIGIN_LABEL: Record<DataOrigin, string> = {
  real: 'Computed from file',
  external: 'External model / source',
  demo: 'Demo data',
  'not-configured': 'Not configured',
}

export function reportSummary(inv: Investigation) {
  const a = inv.assessment
  const lines = [
    `TRUVION INVESTIGATION REPORT — ${inv.id}`,
    `Mode: ${inv.mode.toUpperCase()}${inv.mode === 'demo' ? ' (demonstration data, not real analysis)' : ''}`,
    `File: ${inv.filename} · ${inv.mimeType} · ${formatBytes(inv.size)}`,
    `SHA-256: ${inv.metadata?.sha256 ?? 'n/a'}`,
    `Classification: ${a?.classification ?? 'Pending'}`,
    a ? `Summary: ${a.summary}` : '',
    ...(a ? Object.values(a.dimensions).map((d) => `- ${d.label}: ${d.display} [${ORIGIN_LABEL[d.origin]}]`) : []),
    `Sources discovered: ${inv.sources.length || 'None'}`,
    `Generated: ${formatDate(Date.now())}`,
  ]
  return lines.filter(Boolean).join('\n')
}

export function downloadJson(inv: Investigation) {
  const { previewUrl: _omit, ...rest } = inv
  const blob = new Blob([JSON.stringify({ ...rest, exportedAt: new Date().toISOString() }, null, 2)], {
    type: 'application/json',
  })
  triggerDownload(blob, `${inv.id}.json`)
}

function triggerDownload(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function downloadPdf(inv: Investigation) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const margin = 48
  const width = doc.internal.pageSize.getWidth() - margin * 2
  let y = margin

  const ensure = (h: number) => {
    if (y + h > doc.internal.pageSize.getHeight() - margin) {
      doc.addPage()
      y = margin
    }
  }
  const heading = (t: string) => {
    ensure(30)
    y += 10
    doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(20, 24, 48)
    doc.text(t, margin, y)
    y += 16
  }
  const para = (t: string, size = 10) => {
    doc.setFont('helvetica', 'normal').setFontSize(size).setTextColor(70, 76, 100)
    const lines = doc.splitTextToSize(t, width) as string[]
    lines.forEach((l) => {
      ensure(14)
      doc.text(l, margin, y)
      y += 14
    })
  }

  doc.setFont('helvetica', 'bold').setFontSize(20).setTextColor(20, 24, 48)
  doc.text('Truvion Investigation Report', margin, y)
  y += 20
  para(`${inv.id} · ${formatDate(inv.createdAt)} · Mode: ${inv.mode.toUpperCase()}`)
  if (inv.mode === 'demo') para('DEMONSTRATION DATA — these results are predefined examples and are not real verification.', 10)

  heading('1. Upload details')
  para(`${inv.filename} — ${inv.mimeType} — ${formatBytes(inv.size)}`)
  heading('2. File fingerprint')
  para(`SHA-256: ${inv.metadata?.sha256 ?? 'n/a'}`)
  if (inv.metadata?.trustedHashMatch != null)
    para(`Trusted reference hash: ${inv.metadata.trustedHashMatch ? 'MATCH' : 'NO MATCH'}`)

  heading('3. Final assessment')
  para(`${inv.assessment?.classification ?? 'Pending'} — ${inv.assessment?.summary ?? ''}`)
  inv.assessment &&
    Object.values(inv.assessment.dimensions)
      .filter((d): d is NonNullable<typeof d> => Boolean(d))
      .forEach((d) =>
        para(`• ${d.label}: ${d.display} — ${d.note} [${ORIGIN_LABEL[d.origin]}]`),
      )

  heading('4. Agent findings')
  inv.agents.forEach((a) => {
    para(`${a.name} — ${a.status.toUpperCase()}${a.model ? ` · model: ${a.model}` : ''}`)
    a.findings.forEach((f) => para(`   – ${f.label}: ${f.value} [${ORIGIN_LABEL[f.origin]}]`, 9))
  })

  heading('5. Source discovery')
  if (!inv.sources.length) para('No matching source discovered.')
  inv.sources.forEach((s) =>
    para(
      `• ${s.publisher} — ${s.title} (${s.publishedAt ? formatDate(s.publishedAt) : 'date unknown'}) · similarity ${s.similarity}% · credibility ${s.credibility} [${ORIGIN_LABEL[s.origin]}]`,
    ),
  )

  const a = inv.assessment
  if (a) {
    heading('6. Evidence')
    a.evidence.forEach((e) => para(`• ${e}`))
    heading('7. Conflicting evidence')
    para(a.conflicts.length ? a.conflicts.map((c) => `• ${c}`).join('\n') : 'None identified.')
    heading('8. Unresolved questions & next steps')
    a.unresolved.forEach((u) => para(`• ${u}`))
    a.nextSteps.forEach((n) => para(`→ ${n}`))
    heading('9. Confidence and limitations')
    para(a.methodology)
    para('Model confidence is not real-world truth. Visual similarity is not proof of originality.')
  }

  doc.save(`${inv.id}.pdf`)
}
