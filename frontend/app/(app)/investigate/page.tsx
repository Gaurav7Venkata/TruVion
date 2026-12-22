import type { Metadata } from 'next'
import { NewInvestigation } from '@/components/app/new-investigation'

export const metadata: Metadata = { title: 'New Investigation' }

export default async function InvestigatePage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams
  return <NewInvestigation initialTab={tab === 'demo' ? 'demo' : 'upload'} />
}
