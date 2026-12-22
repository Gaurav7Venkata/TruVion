import Link from 'next/link'
import { Fingerprint, GitCompareArrows, Network, ScanFace, Search, FileCheck2 } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { Logo } from '@/components/truvion/logo'
import { cn } from '@/lib/utils'

const FEATURES = [
  { icon: ScanFace, title: 'AI Deepfake Detection', body: 'Modality-specific analysis for images, video frames, audio and documents with the model name, result and limitations shown.' },
  { icon: Search, title: 'SourceTrace', body: 'Discover the origin. Find earlier appearances, publishers and reference material — or say plainly when none exists.' },
  { icon: Fingerprint, title: 'Metadata Forensics', body: 'SHA-256 fingerprints, magic-byte validation, EXIF, encoding and C2PA Content Credentials inspection.' },
  { icon: Network, title: 'Multi-Agent Investigation', body: 'Seven specialised agents run in parallel where dependencies allow, each reporting status, findings and errors.' },
  { icon: GitCompareArrows, title: 'Cross-Source Verification', body: 'Side-by-side difference viewer, keyframe comparison and factor-by-factor evidence tables.' },
  { icon: FileCheck2, title: 'Evidence Intelligence', body: 'Explainable reports that separate model confidence, source match and provenance instead of one opaque score.' },
]

export function Features() {
  return (
    <section id="features" className="mx-auto max-w-7xl px-6 py-24 md:px-12">
      <div className="flex max-w-2xl flex-col gap-3">
        <p className="text-sm font-medium text-muted-foreground">Platform</p>
        <h2 className="text-3xl font-bold text-balance md:text-4xl">More than “is this fake?”</h2>
        <p className="leading-relaxed text-muted-foreground text-pretty">
          Truvion asks where content came from, whether it matches a legitimate source, how it was edited, and how confident
          you should actually be.
        </p>
      </div>
      <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f) => (
          <article key={f.title} className="flex flex-col gap-3 bg-card p-6">
            <f.icon className="size-5 text-primary" aria-hidden="true" />
            <h3 className="font-semibold">{f.title}</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">{f.body}</p>
          </article>
        ))}
      </div>
    </section>
  )
}

const STEPS = [
  { title: 'Upload', body: 'Drop an image, video, audio file or document. Bytes are validated by content, not extension.' },
  { title: 'Agents investigate', body: 'Metadata, detection, provenance and source discovery run in parallel, then cross-verification and credibility.' },
  { title: 'Evidence compared', body: 'Uploads are compared against references, trusted hashes and publisher records.' },
  { title: 'Report delivered', body: 'A classification with separate confidence dimensions, conflicts, open questions and next steps.' },
]

export function HowItWorks() {
  return (
    <section id="how-it-works" className="border-y border-border bg-secondary/60">
      <div className="mx-auto max-w-7xl px-6 py-24 md:px-12">
        <h2 className="text-3xl font-bold text-balance md:text-4xl">How an investigation works</h2>
        <ol className="mt-12 grid gap-8 md:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex flex-col gap-3">
              <span className="flex size-8 items-center justify-center rounded-full bg-primary font-mono text-xs text-primary-foreground">{i + 1}</span>
              <h3 className="font-semibold">{s.title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{s.body}</p>
            </li>
          ))}
        </ol>
        <p className="mt-12 rounded-xl border border-border bg-background p-5 text-sm leading-relaxed text-muted-foreground">
          <span className="font-semibold text-foreground">Honest by design.</span> Missing metadata is not proof of manipulation.
          Absent C2PA credentials do not mean content is fake. Visual similarity is not proof of originality. Results from
          demo scenarios are always labelled as demonstration data.
        </p>
      </div>
    </section>
  )
}

const STACK = [
  { group: 'Frontend', items: ['React', 'Next.js', 'Tailwind CSS', 'Recharts'] },
  { group: 'Backend', items: ['Java 21', 'Spring Boot', 'Spring Validation', 'Maven'] },
  { group: 'Data', items: ['H2 (prototype)', 'PostgreSQL-ready JPA'] },
  { group: 'AI & forensics', items: ['Hugging Face inference', 'Gemini / AI Gateway', 'C2PA', 'FFmpeg'] },
]

export function TechStack() {
  return (
    <section id="stack" className="mx-auto max-w-7xl px-6 py-24 md:px-12">
      <h2 className="text-3xl font-bold text-balance md:text-4xl">Built on open, swappable foundations</h2>
      <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {STACK.map((s) => (
          <div key={s.group} className="flex flex-col gap-3 rounded-xl border border-border p-5">
            <h3 className="text-sm font-semibold">{s.group}</h3>
            <ul className="flex flex-wrap gap-2">
              {s.items.map((i) => (
                <li key={i} className="rounded-md bg-secondary px-2 py-1 text-xs text-secondary-foreground">{i}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="mt-16 flex flex-col items-center gap-5 rounded-2xl bg-primary px-6 py-14 text-center text-primary-foreground">
        <h2 className="text-3xl font-bold text-balance">Start your first investigation</h2>
        <p className="max-w-xl text-sm leading-relaxed opacity-80">Run real local analysis on your own file, or explore three clearly labelled demo scenarios.</p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link href="/investigate" className={cn(buttonVariants({ variant: 'secondary' }), 'h-11 px-6')}>Start Investigation</Link>
          <Link href="/investigate?tab=demo" className={cn(buttonVariants({ variant: 'outline' }), 'h-11 border-primary-foreground/30 bg-transparent px-6 text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground')}>
            Try a demo scenario
          </Link>
        </div>
      </div>
    </section>
  )
}

export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-6 py-12 md:flex-row md:justify-between md:px-12">
        <div className="flex max-w-sm flex-col gap-3">
          <Logo />
          <p className="text-sm leading-relaxed text-muted-foreground">
            Agentic AI for deepfake detection, authenticity and verification. Built for the Space Stone: Cybersecurity &amp;
            Digital Trust hackathon theme.
          </p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-12 gap-y-2 text-sm">
          <Link href="/dashboard" className="text-muted-foreground hover:text-foreground">Dashboard</Link>
          <Link href="/investigate" className="text-muted-foreground hover:text-foreground">New investigation</Link>
          <Link href="/sourcetrace" className="text-muted-foreground hover:text-foreground">SourceTrace</Link>
          <Link href="/reports" className="text-muted-foreground hover:text-foreground">Reports</Link>
          <Link href="/intelligence" className="text-muted-foreground hover:text-foreground">Threat intelligence</Link>
          <Link href="/settings" className="text-muted-foreground hover:text-foreground">Settings</Link>
        </nav>
      </div>
      <p className="border-t border-border px-6 py-5 text-center text-xs text-muted-foreground">
        Truvion prototype · Detection results are indicators, never proof. Always corroborate with original sources.
      </p>
    </footer>
  )
}
