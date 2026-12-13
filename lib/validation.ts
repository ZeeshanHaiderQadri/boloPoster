import { z } from 'zod'

export const resourceIdSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid resource id')

export const platformSchema = z
  .string()
  .min(1)
  .max(40)
  .regex(/^[a-z0-9_-]+$/, 'Invalid platform')

export function cleanSingleLine(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export const shortNameSchema = z
  .string()
  .min(1)
  .max(255)
  .transform(cleanSingleLine)
  .refine((value) => value.length > 0, 'Name is required')

export const tagSchema = z
  .string()
  .min(1)
  .max(40)
  .transform((value) => cleanSingleLine(value).replace(/^#+/, ''))
  .refine((value) => value.length > 0, 'Tag cannot be empty')

export const tagsSchema = z
  .array(tagSchema)
  .max(20)
  .transform((tags) => {
    const seen = new Set<string>()
    return tags.filter((tag) => {
      const key = tag.toLocaleLowerCase()
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  })

export const coverImageSchema = z
  .string()
  .trim()
  .max(2048)
  .refine(
    (value) => value.startsWith('/') && !value.startsWith('//') && !value.includes('\\'),
    'Cover image must be a local path'
  )
  .nullable()
  .optional()

/**
 * Reads the settings of a connection, ignoring a broken value.
 *
 * A row that was written by an older version of the app may hold anything at
 * all, so every value is checked before it is used.
 */
export function decodeStringMap(value: string | null | undefined): Record<string, string> {
  if (!value) return {}
  try {
    const parsed: unknown = JSON.parse(value)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const result: Record<string, string> = {}
    for (const [key, entry] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof entry === 'string') result[key] = entry
    }
    return result
  } catch {
    return {}
  }
}

export function encodeStringArray(values: string[]): string {
  return JSON.stringify(values)
}

export function decodeStringArray(value: string): string[] {
  try {
    const parsed: unknown = JSON.parse(value)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item): item is string => typeof item === 'string')
  } catch {
    return []
  }
}

function truncateUtf8(value: string, maxBytes: number): string {
  let result = ''
  let bytes = 0
  for (const character of value) {
    const size = Buffer.byteLength(character)
    if (bytes + size > maxBytes) break
    result += character
    bytes += size
  }
  return result
}

export function sanitizeFileName(value: string): string {
  const cleaned = cleanSingleLine(value)
    .replace(/[<>:"/\\|?*]/g, '')
    .replace(/^\.+/, '')
    .trim()

  if (!cleaned) return 'upload'

  const dot = cleaned.lastIndexOf('.')
  const extension = dot > 0 && dot < cleaned.length - 1 ? cleaned.slice(dot, dot + 17) : ''
  const stem = extension ? cleaned.slice(0, dot) : cleaned
  const available = Math.max(1, 255 - Buffer.byteLength(extension))
  return `${truncateUtf8(stem || 'upload', available).trim()}${extension}`
}

export function sanitizeReturnTo(value: unknown): string {
  if (typeof value !== 'string' || value.length > 512) return '/connections'
  if (!value.startsWith('/') || value.startsWith('//')) return '/connections'
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return '/connections'
  try {
    const parsed = new URL(value, 'http://localhost')
    if (parsed.origin !== 'http://localhost') return '/connections'
    return `${parsed.pathname}${parsed.search}`
  } catch {
    return '/connections'
  }
}
