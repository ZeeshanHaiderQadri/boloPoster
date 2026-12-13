import { randomUUID } from 'node:crypto'
import { access, constants, mkdir, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { ApiError } from './api'
import { sanitizeFileName } from './validation'

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024

export type StoredFileType =
  | 'image'
  | 'video'
  | 'document'
  | 'archive'
  | 'code'
  | 'presentation'
  | 'spreadsheet'

const EXTENSION_TYPES: Record<string, StoredFileType> = {
  jpg: 'image', jpeg: 'image', png: 'image', gif: 'image', webp: 'image', avif: 'image', bmp: 'image', tif: 'image', tiff: 'image', heic: 'image',
  mp4: 'video', mov: 'video', m4v: 'video', webm: 'video', avi: 'video', mkv: 'video', mpeg: 'video', mpg: 'video',
  pdf: 'document', txt: 'document', md: 'document', rtf: 'document', doc: 'document', docx: 'document', odt: 'document', epub: 'document',
  zip: 'archive', tar: 'archive', gz: 'archive', tgz: 'archive', '7z': 'archive', rar: 'archive',
  js: 'code', mjs: 'code', cjs: 'code', ts: 'code', tsx: 'code', jsx: 'code', py: 'code', java: 'code', go: 'code', rs: 'code', json: 'code', html: 'code', css: 'code', sh: 'code', sql: 'code', ipynb: 'code',
  ppt: 'presentation', pptx: 'presentation', key: 'presentation', odp: 'presentation',
  xls: 'spreadsheet', xlsx: 'spreadsheet', csv: 'spreadsheet', tsv: 'spreadsheet', ods: 'spreadsheet',
}

const ACTIVE_EXTENSIONS = new Set(['html', 'htm', 'xhtml', 'shtml', 'svg'])
const ACTIVE_MIME_TYPES = new Set([
  'text/html',
  'application/xhtml+xml',
  'image/svg+xml',
  'text/xml',
  'application/xml',
])

export function getLocalStorageDirectory(): string {
  return path.resolve(process.cwd(), process.env.LOCAL_STORAGE_DIR || './data/uploads')
}

export async function ensureLocalStorage(): Promise<string> {
  const directory = getLocalStorageDirectory()
  await mkdir(directory, { recursive: true, mode: 0o700 })
  await access(directory, constants.R_OK | constants.W_OK | constants.X_OK)
  return directory
}

export function resolveStoredPath(storedPath: string): string {
  const root = getLocalStorageDirectory()
  const resolved = path.resolve(root, storedPath)
  const relative = path.relative(root, resolved)
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new ApiError('Invalid stored file path', 500)
  }
  return resolved
}

export function getFileType(name: string, mimeType: string): StoredFileType {
  const extension = name.includes('.') ? name.split('.').pop()?.toLowerCase() ?? '' : ''
  if (EXTENSION_TYPES[extension]) return EXTENSION_TYPES[extension]

  const mime = mimeType.toLowerCase()
  if (mime.startsWith('image/')) return 'image'
  if (mime.startsWith('video/')) return 'video'
  if (mime.startsWith('audio/')) return 'document'
  if (mime.includes('spreadsheet') || mime.includes('csv') || mime.includes('excel')) return 'spreadsheet'
  if (mime.includes('presentation') || mime.includes('powerpoint')) return 'presentation'
  if (mime.includes('zip') || mime.includes('compressed') || mime.includes('archive')) return 'archive'
  if (mime.includes('javascript') || mime.includes('json') || mime.includes('x-sh') || mime.includes('x-python')) return 'code'
  return 'document'
}

export function assertSafeUpload(name: string, mimeType: string, buffer: Buffer): void {
  const extension = name.includes('.') ? name.split('.').pop()?.toLowerCase() ?? '' : ''
  const mime = mimeType.split(';')[0].trim().toLowerCase()
  if (ACTIVE_EXTENSIONS.has(extension) || ACTIVE_MIME_TYPES.has(mime)) {
    throw new ApiError('Active HTML and SVG content is not allowed', 415)
  }

  const prefix = buffer.subarray(0, 8192).toString('utf8').replace(/^\uFEFF/, '').trimStart().toLowerCase()
  if (/<(?:!doctype\s+html|html|head|body|script|svg|iframe|object|embed)\b/i.test(prefix)) {
    throw new ApiError('Active HTML content is not allowed', 415)
  }
}

export async function writeGeneratedFile(name: string, buffer: Buffer): Promise<string> {
  if (buffer.byteLength > MAX_UPLOAD_BYTES) {
    throw new ApiError('File exceeds the 25MB upload limit', 413)
  }

  const directory = await ensureLocalStorage()
  const safeName = sanitizeFileName(name)
  const dot = safeName.lastIndexOf('.')
  const rawExtension = dot > 0 ? safeName.slice(dot).toLowerCase() : ''
  const extension = /^\.[a-z0-9]{1,16}$/.test(rawExtension) ? rawExtension : ''
  const storedPath = `${randomUUID()}${extension}`
  const destination = path.join(directory, storedPath)

  try {
    await writeFile(destination, buffer, { flag: 'wx', mode: 0o600 })
  } catch (error) {
    await unlink(destination).catch(() => undefined)
    throw error
  }

  return storedPath
}

export async function removeStoredFile(storedPath: string): Promise<void> {
  try {
    await unlink(resolveStoredPath(storedPath))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
}

export function safeContentType(mimeType: string): string {
  if (!mimeType || mimeType.length > 255 || /[\u0000-\u001f\u007f]/.test(mimeType)) {
    return 'application/octet-stream'
  }
  return mimeType
}
