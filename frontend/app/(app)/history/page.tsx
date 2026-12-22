import type { Metadata } from 'next'
import { HistoryView } from '@/components/app/history-view'

export const metadata: Metadata = { title: 'Investigation History' }

export default function HistoryPage() {
  return <HistoryView />
}
