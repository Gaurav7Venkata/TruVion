'use client'

import { useSyncExternalStore } from 'react'
import { getConfiguredBackendUrl, resolveSafeBackendUrl } from './backend-url'
import type { Investigation } from './types'

/**
 * Client-side investigation store.
 *
 * In live mode the Spring Boot backend (H2) is the system of record. When the
 * frontend runs on its own, investigations are kept for this browser session
 * only (sessionStorage) — uploaded media bytes are never persisted.
 */

const STORAGE_KEY = 'truvion.investigations.v1'
const SETTINGS_KEY = 'truvion.settings.v1'

export interface TruvionSettings {
  apiUrl: string
  retentionHours: number
  allowExternalProcessing: boolean
  defaultMode: 'local' | 'live'
}

const defaultSettings: TruvionSettings = {
  apiUrl: getConfiguredBackendUrl(),
  retentionHours: 24,
  allowExternalProcessing: false,
  defaultMode: 'local',
}

type Listener = () => void
const listeners = new Set<Listener>()
const emptyList: Investigation[] = []

let investigations: Investigation[] | null = null
let settings: TruvionSettings | null = null

function load() {
  if (investigations !== null) return
  investigations = []
  settings = { ...defaultSettings }
  if (typeof window === 'undefined') return
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    if (raw) investigations = JSON.parse(raw) as Investigation[]
    const rawSettings = window.sessionStorage.getItem(SETTINGS_KEY)
    if (rawSettings) {
      const parsed = JSON.parse(rawSettings) as Partial<TruvionSettings>
      settings = {
        ...defaultSettings,
        ...parsed,
        apiUrl: resolveSafeBackendUrl(parsed.apiUrl),
      }
    }
  } catch {
    investigations = []
  }
  pruneExpired()
}

function pruneExpired() {
  if (!investigations || !settings) return
  const cutoff = Date.now() - settings.retentionHours * 3600_000
  investigations = investigations.filter((i) => i.createdAt >= cutoff)
}

function persist() {
  if (typeof window === 'undefined') return
  try {
    const serialisable = (investigations ?? []).map((i) => ({
      ...i,
      previewUrl: i.previewUrl?.startsWith('blob:') ? undefined : i.previewUrl,
      status: i.status === 'running' ? ('failed' as const) : i.status,
    }))
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(serialisable))
    window.sessionStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    // storage quota or private mode — the in-memory copy still works
  }
}

function emit() {
  persist()
  listeners.forEach((l) => l())
}

function subscribe(listener: Listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const investigationStore = {
  getAll(): Investigation[] {
    load()
    return investigations!
  },
  get(id: string) {
    return this.getAll().find((i) => i.id === id)
  },
  upsert(inv: Investigation) {
    load()
    const idx = investigations!.findIndex((i) => i.id === inv.id)
    investigations =
      idx === -1 ? [inv, ...investigations!] : investigations!.map((i) => (i.id === inv.id ? inv : i))
    emit()
  },
  update(id: string, patch: (inv: Investigation) => Investigation) {
    const current = this.get(id)
    if (current) this.upsert(patch(current))
  },
  remove(id: string) {
    load()
    const target = investigations!.find((i) => i.id === id)
    if (target?.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(target.previewUrl)
    investigations = investigations!.filter((i) => i.id !== id)
    emit()
  },
  clear() {
    load()
    investigations = []
    emit()
  },
}

export const settingsStore = {
  get(): TruvionSettings {
    load()
    return settings!
  },
  set(patch: Partial<TruvionSettings>) {
    load()
    const nextApiUrl =
      patch.apiUrl !== undefined ? resolveSafeBackendUrl(patch.apiUrl) : resolveSafeBackendUrl(settings!.apiUrl)
    settings = { ...settings!, ...patch, apiUrl: nextApiUrl }
    pruneExpired()
    emit()
  },
}

export function useInvestigations() {
  return useSyncExternalStore(
    subscribe,
    () => investigationStore.getAll(),
    () => emptyList,
  )
}

export function useInvestigation(id: string) {
  const all = useInvestigations()
  return all.find((i) => i.id === id)
}

export function useSettings() {
  return useSyncExternalStore(
    subscribe,
    () => settingsStore.get(),
    () => defaultSettings,
  )
}
