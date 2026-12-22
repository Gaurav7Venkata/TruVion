import type { Metadata } from 'next'
import { Suspense } from 'react'
import { AssistantView } from '@/components/app/assistant-view'

export const metadata: Metadata = { title: 'Truvion Intelligence' }

export default function AssistantPage() {
  return (
    <Suspense>
      <AssistantView />
    </Suspense>
  )
}
