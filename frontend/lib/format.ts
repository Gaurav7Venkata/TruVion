export function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`
}

export function formatDate(value: number | string | undefined) {
  if (value === undefined) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatDuration(seconds?: number) {
  if (seconds === undefined || !Number.isFinite(seconds)) return '—'
  const m = Math.floor(seconds / 60)
  const s = (seconds % 60).toFixed(1)
  return m > 0 ? `${m}m ${s}s` : `${s}s`
}

export function formatMs(start?: number, end?: number) {
  if (!start) return '—'
  const ms = (end ?? Date.now()) - start
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`
}

export function shortHash(hash?: string) {
  if (!hash) return '—'
  return `${hash.slice(0, 10)}…${hash.slice(-8)}`
}

export function formatModelScore(rawScore: number): string {
  return `${(rawScore * 100).toFixed(2)} / 100`
}

export function newInvestigationId() {
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase()
  const date = new Date().toISOString().slice(2, 10).replace(/-/g, '')
  return `TRV-${date}-${rand}`
}
