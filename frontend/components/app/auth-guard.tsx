'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { investigationStore } from '@/lib/store'
import { getSupabaseBrowserClient } from '@/lib/supabase'

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [status, setStatus] = useState<'checking' | 'authenticated' | 'unauthenticated'>('checking')
  const activeUserIdRef = useRef<string | null>(null)

  const query = searchParams.toString()
  const currentTarget = query ? `${pathname}?${query}` : pathname

  useEffect(() => {
    const supabase = getSupabaseBrowserClient()
    if (!supabase) {
      setStatus('unauthenticated')
      router.replace(`/login?next=${encodeURIComponent(currentTarget)}`)
      return
    }

    let mounted = true

    const syncSession = (userId: string | null) => {
      if (!mounted) return
      if (!userId) {
        if (activeUserIdRef.current !== null) {
          investigationStore.clear()
        }
        activeUserIdRef.current = null
        setStatus('unauthenticated')
        router.replace(`/login?next=${encodeURIComponent(currentTarget)}`)
        return
      }
      if (activeUserIdRef.current && activeUserIdRef.current !== userId) {
        investigationStore.clear()
      }
      activeUserIdRef.current = userId
      setStatus('authenticated')
    }

    void supabase.auth.getSession().then(({ data }) => {
      syncSession(data.session?.user?.id ?? null)
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      syncSession(session?.user?.id ?? null)
    })

    return () => {
      mounted = false
      listener.subscription.unsubscribe()
    }
  }, [currentTarget, router])

  if (status !== 'authenticated') {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background px-4">
        <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-5 py-4 text-sm text-muted-foreground shadow-sm">
          <Loader2 className="size-4 animate-spin text-primary" aria-hidden="true" />
          <span>Verifying TruVion session…</span>
        </div>
      </div>
    )
  }

  return <>{children}</>
}
