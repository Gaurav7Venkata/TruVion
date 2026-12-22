'use client'

import type { C2paStatus, Modality } from './types'

/** Real, in-browser forensic primitives. Nothing here is simulated. */

export const ACCEPTED_TYPES: Record<string, { label: string; modality: Modality; ext: string[] }> = {
  'image/jpeg': { label: 'JPEG image', modality: 'image', ext: ['jpg', 'jpeg'] },
  'image/png': { label: 'PNG image', modality: 'image', ext: ['png'] },
  'image/webp': { label: 'WEBP image', modality: 'image', ext: ['webp'] },
  'video/mp4': { label: 'MP4 video', modality: 'video', ext: ['mp4'] },
  'video/quicktime': { label: 'MOV video', modality: 'video', ext: ['mov'] },
  'video/webm': { label: 'WEBM video', modality: 'video', ext: ['webm'] },
  'audio/mpeg': { label: 'MP3 audio', modality: 'audio', ext: ['mp3'] },
  'audio/wav': { label: 'WAV audio', modality: 'audio', ext: ['wav'] },
  'audio/mp4': { label: 'M4A audio', modality: 'audio', ext: ['m4a'] },
  'application/pdf': { label: 'PDF document', modality: 'document', ext: ['pdf'] },
  'text/plain': { label: 'Text document', modality: 'document', ext: ['txt', 'md', 'csv'] },
}

export const MAX_FILE_BYTES = 100 * 1024 * 1024

export const ACCEPT_ATTR = Object.values(ACCEPTED_TYPES)
  .flatMap((t) => t.ext.map((e) => `.${e}`))
  .join(',')

function ascii(bytes: Uint8Array, start: number, len: number) {
  return String.fromCharCode(...bytes.slice(start, start + len))
}

/** Identify a file from its leading bytes (magic numbers), not its extension. */
export function sniffType(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  if (bytes[0] === 0x89 && ascii(bytes, 1, 3) === 'PNG') return 'image/png'
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') return 'image/webp'
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WAVE') return 'audio/wav'
  if (ascii(bytes, 0, 4) === '%PDF') return 'application/pdf'
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return 'video/webm'
  if (ascii(bytes, 0, 3) === 'ID3' || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)) return 'audio/mpeg'
  if (ascii(bytes, 4, 4) === 'ftyp') {
    const brand = ascii(bytes, 8, 4)
    if (brand === 'qt  ') return 'video/quicktime'
    if (brand.startsWith('M4A')) return 'audio/mp4'
    return 'video/mp4'
  }
  const sample = bytes.slice(0, 512)
  const printable = sample.filter((b) => b === 9 || b === 10 || b === 13 || (b >= 32 && b < 127) || b >= 128).length
  if (printable / sample.length > 0.97) return 'text/plain'
  return null
}

export function sanitizeFilename(name: string) {
  return name.replace(/[^\w.\- ]+/g, '_').replace(/\.{2,}/g, '.').slice(0, 120)
}

export function extensionOf(name: string) {
  return name.split('.').pop()?.toLowerCase() ?? ''
}

export async function sha256Hex(buffer: ArrayBuffer) {
  const digest = await crypto.subtle.digest('SHA-256', buffer)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export async function readMediaDimensions(
  file: File,
  modality: Modality,
): Promise<{ width?: number; height?: number; duration?: number }> {
  const url = URL.createObjectURL(file)
  try {
    if (modality === 'image') {
      const bmp = await createImageBitmap(file)
      const out = { width: bmp.width, height: bmp.height }
      bmp.close()
      return out
    }
    if (modality === 'video' || modality === 'audio') {
      return await new Promise((resolve) => {
        const el = document.createElement(modality === 'video' ? 'video' : 'audio')
        el.preload = 'metadata'
        const done = () =>
          resolve({
            duration: Number.isFinite(el.duration) ? el.duration : undefined,
            width: el instanceof HTMLVideoElement ? el.videoWidth || undefined : undefined,
            height: el instanceof HTMLVideoElement ? el.videoHeight || undefined : undefined,
          })
        el.onloadedmetadata = done
        el.onerror = () => resolve({})
        setTimeout(() => resolve({}), 8000)
        el.src = url
      })
    }
    return {}
  } catch {
    return {}
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Minimal EXIF (TIFF IFD0 + ExifIFD) reader for JPEG files. */
export function readExif(bytes: Uint8Array): Record<string, string> {
  const out: Record<string, string> = {}
  let offset = 2
  while (offset < bytes.length - 4) {
    if (bytes[offset] !== 0xff) break
    const marker = bytes[offset + 1]
    const len = (bytes[offset + 2] << 8) | bytes[offset + 3]
    if (marker === 0xe1 && ascii(bytes, offset + 4, 4) === 'Exif') {
      const tiff = offset + 10
      const view = new DataView(bytes.buffer, bytes.byteOffset)
      const little = ascii(bytes, tiff, 2) === 'II'
      const u16 = (o: number) => view.getUint16(o, little)
      const u32 = (o: number) => view.getUint32(o, little)
      const tags: Record<number, string> = {
        0x010f: 'Make',
        0x0110: 'Model',
        0x0131: 'Software',
        0x0132: 'DateTime',
        0x9003: 'DateTimeOriginal',
        0x9004: 'DateTimeDigitized',
      }
      const readIfd = (ifd: number) => {
        if (ifd <= 0 || ifd + 2 > bytes.length) return
        const count = u16(ifd)
        for (let i = 0; i < count; i++) {
          const entry = ifd + 2 + i * 12
          if (entry + 12 > bytes.length) return
          const tag = u16(entry)
          const type = u16(entry + 2)
          const n = u32(entry + 4)
          if (tag === 0x8769) readIfd(tiff + u32(entry + 8))
          if (tags[tag] && type === 2) {
            const valueOffset = n > 4 ? tiff + u32(entry + 8) : entry + 8
            out[tags[tag]] = ascii(bytes, valueOffset, n).replace(/\0+$/, '').trim()
          }
        }
      }
      try {
        readIfd(tiff + u32(tiff + 4))
      } catch {
        // malformed EXIF — return whatever was parsed
      }
      break
    }
    offset += 2 + len
  }
  return out
}

/** Reads the Info dictionary fields that most PDFs keep near the start or end. */
export function readPdfInfo(bytes: Uint8Array): Record<string, string> {
  const text = new TextDecoder('latin1').decode(
    bytes.length > 400_000 ? new Uint8Array([...bytes.slice(0, 200_000), ...bytes.slice(-200_000)]) : bytes,
  )
  const out: Record<string, string> = {}
  for (const key of ['Title', 'Author', 'Creator', 'Producer', 'CreationDate', 'ModDate']) {
    const m = text.match(new RegExp(`/${key}\\s*\\(([^)]{0,200})\\)`))
    if (m) out[key] = m[1]
  }
  return out
}

/**
 * Looks for a C2PA JUMBF manifest store label in the file. This only detects
 * presence — validating the signature chain requires the backend C2PA verifier.
 */
export function scanForC2pa(bytes: Uint8Array): { status: C2paStatus; detail: string } {
  const needle = [0x63, 0x32, 0x70, 0x61] // "c2pa"
  const limit = Math.min(bytes.length - 4, 8 * 1024 * 1024)
  for (let i = 0; i < limit; i++) {
    if (bytes[i] === needle[0] && bytes[i + 1] === needle[1] && bytes[i + 2] === needle[2] && bytes[i + 3] === needle[3]) {
      return {
        status: 'manifest-detected',
        detail: `C2PA manifest label found at byte offset ${i}. Signature validation requires the backend C2PA verifier.`,
      }
    }
  }
  return {
    status: 'not-found',
    detail: 'No C2PA Content Credentials embedded. Absence of credentials does not indicate the content is fake.',
  }
}
