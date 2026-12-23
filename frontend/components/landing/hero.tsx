import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { Logo } from '@/components/truvion/logo'
import { cn } from '@/lib/utils'
import { ScanVisual } from './scan-visual'

export function SiteHeader() {
  return (
    <header className="relative z-10 mx-auto flex w-full max-w-7xl items-center justify-between px-6 py-6 md:px-12">
      <Logo />
      <nav aria-label="Primary" className="hidden items-center gap-8 text-sm text-muted-foreground md:flex">
        <a href="#features" className="transition-colors hover:text-foreground">Features</a>
        <a href="#how-it-works" className="transition-colors hover:text-foreground">How it works</a>
        <a href="#stack" className="transition-colors hover:text-foreground">Technology</a>
        <Link href="/dashboard" className="transition-colors hover:text-foreground">Dashboard</Link>
      </nav>
    </header>
  )
}

export function Hero() {
  return (
    <section className="relative overflow-hidden bg-white">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-0 h-full bg-top bg-no-repeat"
        style={{
          backgroundImage: "url('/truvion-landing-reference.webp')",
          backgroundSize: "100% auto",
        }}
      />
      <SiteHeader />
      <div className="relative z-10 mx-auto flex max-w-5xl flex-col items-center gap-6 px-6 pt-16 pb-16 text-center md:pt-24">
        <span className="inline-flex items-center gap-2 rounded-full border border-border bg-background/80 px-3 py-1 text-xs font-medium text-muted-foreground backdrop-blur animate-fade-up">
          <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
          Agentic digital trust &amp; media verification
        </span>
        <h1 className="text-5xl leading-[1.05] font-bold text-balance md:text-7xl animate-fade-up [animation-delay:80ms]">
          See Beyond Deception.
        </h1>
        <p className="max-w-2xl text-lg leading-relaxed text-muted-foreground text-pretty animate-fade-up [animation-delay:160ms]">
          Truvion deploys seven collaborating AI agents to investigate digital content — detecting manipulation, tracing
          origins, verifying provenance and producing evidence-backed authenticity reports.
        </p>
        <div className="flex flex-col items-center gap-3 sm:flex-row animate-fade-up [animation-delay:240ms]">
          <Link href="/investigate" className={cn(buttonVariants(), 'h-11 rounded-lg px-6 text-sm')}>
            Start Investigation
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
          <Link href="/dashboard" className={cn(buttonVariants({ variant: 'outline' }), 'h-11 rounded-lg bg-background px-6 text-sm')}>
            Explore Platform
          </Link>
        </div>
      </div>
      <div className="relative z-10 mx-auto max-w-5xl px-6 pb-24 animate-fade-up [animation-delay:320ms]">
        <ScanVisual />
      </div>
    </section>
  )
}
