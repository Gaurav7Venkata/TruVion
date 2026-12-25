'use client'

import { useState } from 'react'
import { CheckCircle2, Loader2, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { PageHeader, Panel } from '@/components/truvion/page'
import { checkBackend, type BackendHealth } from '@/lib/orchestrator'
import { getConfiguredBackendUrl, isProductionEnv, isTrustedBackendUrl } from '@/lib/backend-url'
import { investigationStore, settingsStore, useSettings } from '@/lib/store'

export function SettingsView() {
  const settings = useSettings()
  const isProd = isProductionEnv()
  const configuredUrl = getConfiguredBackendUrl()
  const [apiUrl, setApiUrl] = useState(isProd ? configuredUrl : settings.apiUrl)
  const [checking, setChecking] = useState(false)
  const [health, setHealth] = useState<BackendHealth | null>(null)
  const [healthError, setHealthError] = useState<string | null>(null)

  const urlValid =
    isProd || apiUrl === '' || (/^https?:\/\/[^\s]+$/.test(apiUrl.trim()) && isTrustedBackendUrl(apiUrl.trim()))

  async function test() {
    if (!apiUrl || !urlValid) return
    setChecking(true)
    setHealth(null)
    setHealthError(null)
    try {
      setHealth(await checkBackend(apiUrl.trim()))
    } catch (e) {
      setHealthError(e instanceof Error ? e.message : 'Backend unreachable')
    } finally {
      setChecking(false)
    }
  }

  return (
    <>
      <PageHeader title="Settings" description="Settings are stored in this browser. API keys never belong here — they live on the backend." />

      <Panel title="Truvion backend" description="The FastAPI service runs MS-EffGCViT B0 image detection, EXIF/C2PA forensics, and agent evaluation. Leave empty for local browser analysis.">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="api-url">API base URL</Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id="api-url"
                value={isProd ? configuredUrl : apiUrl}
                onChange={(e) => setApiUrl(e.target.value)}
                readOnly={isProd}
                disabled={isProd}
                placeholder="http://127.0.0.1:8000"
                className="font-mono text-sm"
                aria-invalid={!urlValid}
              />
              <Button variant="outline" onClick={test} disabled={!apiUrl || !urlValid || checking}>
                {checking && <Loader2 className="size-4 animate-spin" aria-hidden="true" />} Test connection
              </Button>
              {!isProd && (
                <Button
                  disabled={!urlValid}
                  onClick={() => {
                    settingsStore.set({ apiUrl: apiUrl.trim() })
                    toast.success(apiUrl ? 'Backend saved' : 'Switched to local analysis')
                  }}
                >
                  Save
                </Button>
              )}
            </div>
            {isProd && (
              <p className="text-xs text-muted-foreground">
                Locked to the configured production backend (`NEXT_PUBLIC_TRUVION_API_URL`) to protect your session token.
              </p>
            )}
            {!isProd && !urlValid && (
              <p className="text-xs text-destructive">
                Enter the configured backend URL or a local http://localhost / http://127.0.0.1 URL.
              </p>
            )}
          </div>
          {healthError && (
            <p role="alert" className="flex items-center gap-2 text-sm text-destructive">
              <XCircle className="size-4" aria-hidden="true" /> {healthError}
            </p>
          )}
          {health && (
            <div className="flex flex-col gap-2 rounded-lg bg-secondary p-4">
              <p className="flex items-center gap-2 text-sm font-medium">
                <CheckCircle2 className="size-4 text-success" aria-hidden="true" /> Backend status: {health.status}
              </p>
              <ul className="grid gap-1 text-xs sm:grid-cols-2">
                <li className="flex items-center gap-2">
                  <span className={health.model_loaded ? 'size-1.5 rounded-full bg-success' : 'size-1.5 rounded-full bg-warning'} aria-hidden="true" />
                  face_detector_loaded: {health.model_loaded ? 'true' : 'false'}
                </li>
                <li className="flex items-center gap-2">
                  <span className={health.ai_detector_loaded ? 'size-1.5 rounded-full bg-success' : 'size-1.5 rounded-full bg-warning'} aria-hidden="true" />
                  ai_detector_loaded: {health.ai_detector_loaded ? 'true' : 'false'}
                </li>
                <li className="font-mono">face_model: {health.model} ({health.dataset})</li>
                {health.ai_detector_model && <li className="font-mono">ai_model: {health.ai_detector_model}</li>}
                <li className="font-mono">device: {health.device}</li>
              </ul>
            </div>
          )}
        </div>
      </Panel>

      <Panel title="Privacy">
        <div className="flex flex-col gap-6">
          <div className="flex items-start justify-between gap-6">
            <Label htmlFor="external" className="flex flex-col items-start gap-1 font-normal">
              <span className="text-sm font-medium">Allow external processing</span>
              <span className="text-xs leading-relaxed text-muted-foreground">Required for live analysis. Uploaded files are sent to your backend and may be forwarded to the detection and search providers it uses.</span>
            </Label>
            <Switch id="external" checked={settings.allowExternalProcessing} onCheckedChange={(v) => settingsStore.set({ allowExternalProcessing: v })} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="retention">Retention</Label>
            <select
              id="retention"
              value={settings.retentionHours}
              onChange={(e) => settingsStore.set({ retentionHours: Number(e.target.value) })}
              className="h-9 w-full max-w-xs rounded-md border border-input bg-card px-3 text-sm"
            >
              <option value={1}>1 hour</option>
              <option value={24}>24 hours</option>
              <option value={168}>7 days</option>
            </select>
            <p className="text-xs text-muted-foreground">Investigation records older than this are deleted from this browser.</p>
          </div>
          <div>
            <Button
              variant="outline"
              className="border-destructive/40 text-destructive hover:bg-destructive/10"
              onClick={() => {
                investigationStore.getAll().forEach((i) => investigationStore.remove(i.id))
                toast.success('All investigations deleted')
              }}
            >
              Delete all investigations
            </Button>
          </div>
        </div>
      </Panel>
    </>
  )
}
