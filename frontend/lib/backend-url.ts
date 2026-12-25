const DEFAULT_DEV_BACKEND_URL = 'http://127.0.0.1:8000'
const LOCALHOST_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]', '::1'])

export function isProductionEnv(): boolean {
  return process.env.NODE_ENV === 'production'
}

export function getConfiguredBackendUrl(): string {
  const raw = process.env.NEXT_PUBLIC_TRUVION_API_URL?.trim() || DEFAULT_DEV_BACKEND_URL
  return raw.replace(/\/$/, '')
}

function parseHttpUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw.trim())
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export function isTrustedBackendUrl(
  candidateUrl: string,
  configuredUrl: string = getConfiguredBackendUrl(),
  isProd: boolean = isProductionEnv(),
): boolean {
  const candidate = parseHttpUrl(candidateUrl)
  if (!candidate) return false

  const configured = parseHttpUrl(configuredUrl)
  if (configured && candidate.origin === configured.origin) {
    return true
  }

  if (!isProd && candidate.protocol === 'http:' && LOCALHOST_HOSTNAMES.has(candidate.hostname)) {
    return true
  }

  return false
}

export function resolveSafeBackendUrl(
  candidateUrl?: string | null,
  configuredUrl: string = getConfiguredBackendUrl(),
  isProd: boolean = isProductionEnv(),
): string {
  const cleanConfigured = configuredUrl.trim().replace(/\/$/, '')
  if (isProd) {
    return cleanConfigured
  }
  const cleanCandidate = (candidateUrl ?? '').trim().replace(/\/$/, '')
  if (!cleanCandidate) {
    return ''
  }
  return isTrustedBackendUrl(cleanCandidate, cleanConfigured, false) ? cleanCandidate : cleanConfigured
}

export function assertTrustedBackendUrl(
  candidateUrl: string,
  configuredUrl: string = getConfiguredBackendUrl(),
  isProd: boolean = isProductionEnv(),
): string {
  const clean = candidateUrl.trim().replace(/\/$/, '')
  if (!isTrustedBackendUrl(clean, configuredUrl, isProd)) {
    throw new Error('Refused to send authentication credentials to an untrusted backend URL.')
  }
  return clean
}

export async function getAuthorizedHeadersForUrl(
  candidateUrl: string,
  getToken: () => Promise<string | null>,
  configuredUrl: string = getConfiguredBackendUrl(),
  isProd: boolean = isProductionEnv(),
): Promise<Record<string, string>> {
  assertTrustedBackendUrl(candidateUrl, configuredUrl, isProd)
  const token = await getToken()
  if (!token) {
    throw new Error('Authentication required. Please sign in to access TruVion.')
  }
  return { Authorization: `Bearer ${token}` }
}
