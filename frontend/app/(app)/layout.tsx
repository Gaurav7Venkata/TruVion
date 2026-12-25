import { Suspense } from 'react'
import { Loader2 } from 'lucide-react'
import { AppShell } from '@/components/app/app-shell'
import { AuthGuard } from '@/components/app/auth-guard'

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-background">
          <Loader2 className="size-5 animate-spin text-primary" aria-hidden="true" />
        </div>
      }
    >
      <AuthGuard>
        <AppShell>{children}</AppShell>
      </AuthGuard>
    </Suspense>
  )
}
