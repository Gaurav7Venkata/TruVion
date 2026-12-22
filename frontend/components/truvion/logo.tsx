import Link from 'next/link'
import { cn } from '@/lib/utils'

export function Logo({ className, href = '/' }: { className?: string; href?: string }) {
  return (
    <Link href={href} className={cn('inline-flex items-center gap-2 font-heading text-xl font-semibold tracking-tight', className)}>
      <span aria-hidden="true" className="relative flex size-7 items-center justify-center rounded-md bg-primary">
        <span className="size-3 rounded-full border-2 border-primary-foreground" />
        <span className="absolute size-1 rounded-full bg-lavender" />
      </span>
      Truvion
    </Link>
  )
}
