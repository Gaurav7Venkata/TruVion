import type { Metadata } from 'next'
import { SourceTraceView } from '@/components/app/sourcetrace-view'

export const metadata: Metadata = { title: 'SourceTrace' }

export default function SourceTracePage() {
  return <SourceTraceView />
}
