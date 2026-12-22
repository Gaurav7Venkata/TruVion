'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { FilePlus2, FileText, History, LayoutDashboard, Menu, Radar, Search, Settings, Sparkles, X } from 'lucide-react'
import { Logo } from '@/components/truvion/logo'
import { useInvestigations, useSettings } from '@/lib/store'
import { cn } from '@/lib/utils'

const NAV = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/investigate', label: 'New Investigation', icon: FilePlus2 },
  { href: '/history', label: 'Investigation History', icon: History, match: ['/investigation', '/forensics', '/comparison'] },
  { href: '/sourcetrace', label: 'SourceTrace', icon: Search },
  { href: '/intelligence', label: 'Threat Intelligence', icon: Radar },
  { href: '/reports', label: 'Verification Reports', icon: FileText },
  { href: '/assistant', label: 'Truvion Intelligence', icon: Sparkles },
  { href: '/settings', label: 'Settings', icon: Settings },
]

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()
  const investigations = useInvestigations()
  const running = investigations.filter((i) => i.status === 'running').length
  return (
    <nav aria-label="Application" className="flex flex-col gap-0.5">
      {NAV.map((item) => {
        const active = pathname.startsWith(item.href) || item.match?.some((m) => pathname.startsWith(m))
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors',
              active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
            )}
          >
            <item.icon className="size-4" aria-hidden="true" />
            <span className="flex-1">{item.label}</span>
            {item.href === '/history' && running > 0 && (
              <span className="rounded-full bg-lavender px-1.5 text-[11px] font-semibold text-primary">{running}</span>
            )}
          </Link>
        )
      })}
    </nav>
  )
}

function ConnectionStatus() {
  const settings = useSettings()
  const live = Boolean(settings.apiUrl)
  return (
    <Link href="/settings" className="flex flex-col gap-1 rounded-lg border border-border p-3 text-xs hover:bg-secondary">
      <span className="flex items-center gap-2 font-medium">
        <span className={cn('size-2 rounded-full', live ? 'bg-success' : 'bg-muted-foreground')} aria-hidden="true" />
        {live ? 'Backend configured' : 'Local analysis mode'}
      </span>
      <span className="leading-relaxed text-muted-foreground">
        {live ? settings.apiUrl : 'Models and search providers not connected. Configure in Settings.'}
      </span>
    </Link>
  )
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-6 border-r border-border bg-card p-4 lg:flex">
        <Logo href="/" className="px-2 pt-2" />
        <NavLinks />
        <div className="mt-auto">
          <ConnectionStatus />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-card px-4 py-3 lg:hidden">
          <Logo href="/" />
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="rounded-md p-2 hover:bg-secondary"
            aria-label="Open navigation"
          >
            <Menu className="size-5" />
          </button>
        </div>
        {open && (
          <div className="fixed inset-0 z-40 bg-foreground/30 lg:hidden" onClick={() => setOpen(false)}>
            <div className="flex h-full w-72 flex-col gap-6 bg-card p-4" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between">
                <Logo href="/" />
                <button type="button" onClick={() => setOpen(false)} className="rounded-md p-2 hover:bg-secondary" aria-label="Close navigation">
                  <X className="size-5" />
                </button>
              </div>
              <NavLinks onNavigate={() => setOpen(false)} />
              <div className="mt-auto">
                <ConnectionStatus />
              </div>
            </div>
          </div>
        )}
        <main className="flex-1 bg-background">
          <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-8 md:px-8 animate-fade-up">{children}</div>
        </main>
      </div>
    </div>
  )
}
