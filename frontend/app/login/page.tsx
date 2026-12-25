'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useState } from 'react'
import { ArrowLeft, Loader2, Lock, Mail, ShieldCheck } from 'lucide-react'
import { Logo } from '@/components/truvion/logo'
import { Button } from '@/components/ui/button'
import { investigationStore } from '@/lib/store'
import { getSupabaseBrowserClient, isSupabaseAuthConfigured } from '@/lib/supabase'
import { cn } from '@/lib/utils'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MIN_PASSWORD_LENGTH = 6

function sanitizeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/dashboard'
  return raw
}

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const nextPath = sanitizeNextPath(searchParams.get('next'))

  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [checkingSession, setCheckingSession] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const configured = isSupabaseAuthConfigured()

  useEffect(() => {
    const supabase = getSupabaseBrowserClient()
    if (!supabase) {
      setCheckingSession(false)
      return
    }
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        router.replace(nextPath)
      } else {
        setCheckingSession(false)
      }
    })
  }, [nextPath, router])

  function switchMode(nextMode: 'signin' | 'signup') {
    setMode(nextMode)
    setError(null)
    setNotice(null)
    setPassword('')
    setConfirmPassword('')
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setNotice(null)

    const trimmedEmail = email.trim().toLowerCase()
    if (!EMAIL_RE.test(trimmedEmail)) {
      setError('Enter a valid email address.')
      return
    }

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`)
      return
    }

    if (mode === 'signup' && password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    const supabase = getSupabaseBrowserClient()
    if (!supabase) {
      setError('Supabase Auth is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.')
      return
    }

    setLoading(true)
    try {
      if (mode === 'signin') {
        const { data, error: signInError } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        })
        if (signInError || !data.session) {
          setError(signInError?.message ?? 'Invalid email or password.')
          return
        }
        investigationStore.clear()
        router.replace(nextPath)
        return
      }

      const { data, error: signUpError } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
      })
      if (signUpError) {
        setError(signUpError.message)
        return
      }

      if (data.session) {
        investigationStore.clear()
        router.replace(nextPath)
        return
      }

      setMode('signin')
      setPassword('')
      setConfirmPassword('')
      setNotice(`Account created for ${trimmedEmail}. Check your email to confirm your account, then sign in.`)
    } catch {
      setError(
        mode === 'signin'
          ? 'Unable to sign in. Check your connection and try again.'
          : 'Unable to create account. Check your connection and try again.',
      )
    } finally {
      setLoading(false)
    }
  }

  if (checkingSession) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#090d16] text-slate-300">
        <Loader2 className="mr-2 size-4 animate-spin text-blue-500" aria-hidden="true" />
        <span className="text-sm">Checking session…</span>
      </div>
    )
  }

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-[#090d16] px-4 py-12 text-slate-100">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(59,130,246,0.18),transparent_55%)]"
      />

      <div className="relative z-10 w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <div className="rounded-lg bg-white/95 px-3 py-1.5 shadow-sm">
            <Logo href="/" />
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 transition-colors hover:text-white"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Back to home
          </Link>
        </div>

        <div className="rounded-2xl border border-slate-800/90 bg-[#0f1624]/95 p-7 shadow-2xl backdrop-blur">
          <div className="mb-5 flex flex-col gap-2">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-0.5 text-[11px] font-medium text-blue-400">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              Supabase Authentication
            </span>
            <h1 className="font-heading text-2xl font-bold tracking-tight text-white">
              {mode === 'signin' ? 'Sign in to TruVion' : 'Create a TruVion account'}
            </h1>
            <p className="text-sm text-slate-400">
              {mode === 'signin'
                ? 'Sign in with your email and password to access your private investigations.'
                : 'Register with your email and a password to start running private investigations.'}
            </p>
          </div>

          <div className="mb-5 grid grid-cols-2 gap-1 rounded-lg border border-slate-800 bg-slate-900/80 p-1">
            <button
              type="button"
              onClick={() => switchMode('signin')}
              className={cn(
                'rounded-md py-2 text-xs font-medium transition-colors',
                mode === 'signin' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white',
              )}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={cn(
                'rounded-md py-2 text-xs font-medium transition-colors',
                mode === 'signup' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white',
              )}
            >
              Sign Up
            </button>
          </div>

          {!configured && (
            <div className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
              Supabase Auth environment variables are not set (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
            </div>
          )}

          {error && (
            <div role="alert" className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
              {error}
            </div>
          )}

          {notice && (
            <div className="mb-4 rounded-lg border border-blue-500/40 bg-blue-500/10 p-3 text-xs text-blue-200">
              {notice}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-300">
              Email address
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="h-11 w-full rounded-lg border border-slate-700 bg-slate-900/90 pr-3 pl-9 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </label>

            <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-300">
              Password
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
                <input
                  type="password"
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  minLength={MIN_PASSWORD_LENGTH}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'signin' ? 'Enter your password' : `At least ${MIN_PASSWORD_LENGTH} characters`}
                  className="h-11 w-full rounded-lg border border-slate-700 bg-slate-900/90 pr-3 pl-9 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </label>

            {mode === 'signup' && (
              <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-300">
                Confirm password
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
                  <input
                    type="password"
                    autoComplete="new-password"
                    minLength={MIN_PASSWORD_LENGTH}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className="h-11 w-full rounded-lg border border-slate-700 bg-slate-900/90 pr-3 pl-9 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </label>
            )}

            <Button
              type="submit"
              disabled={loading || !configured}
              className="mt-1 h-11 w-full rounded-lg bg-blue-600 text-sm font-medium text-white hover:bg-blue-500"
            >
              {loading ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  {mode === 'signin' ? 'Signing in…' : 'Creating account…'}
                </>
              ) : mode === 'signin' ? (
                'Sign In'
              ) : (
                'Create Account'
              )}
            </Button>
          </form>
        </div>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-[#090d16] text-slate-300">
          <Loader2 className="mr-2 size-4 animate-spin text-blue-500" aria-hidden="true" />
          <span className="text-sm">Loading sign-in…</span>
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  )
}
