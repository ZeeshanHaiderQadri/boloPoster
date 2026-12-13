import { createHash, randomUUID } from 'node:crypto'
import { chmod, mkdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { z } from 'zod'
import { ApiError } from './api'
import { getLocalStorageDirectory, MAX_UPLOAD_BYTES } from './storage'
import type { WorkspaceUser } from './workspace'

export const DEFAULT_OLLAMA_BASE_URL = 'http://127.0.0.1:11434'

export const AI_MODEL_IDS = [
  'ollama-llama3',
  'ollama-mistral',
  'openai-gpt4o',
  'openai-gpt4o-mini',
  'anthropic-claude-3.5-sonnet',
  'google-gemini-1.5-pro',
  'openai-dalle3',
  'openai-gpt-image-1',
] as const

export type AiModelId = (typeof AI_MODEL_IDS)[number] | (string & {})

const aiModelSchema = z.string().max(200)

export const ollamaBaseUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(2048)
  .refine((value) => !/[\u0000-\u001f\u007f\s]/.test(value), 'Invalid Ollama base URL')
  .refine((value) => {
    try {
      const url = new URL(value)
      return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && !url.search && !url.hash
    } catch {
      return false
    }
  }, 'Ollama base URL must be an HTTP(S) URL without credentials, query, or fragment')
  .transform((value) => new URL(value).toString().replace(/\/$/, ''))

const displayNameSchema = z.string().trim().min(1).max(120)
const emailSchema = z.string().trim().email().max(254)
const timezoneSchema = z.string().trim().min(1).max(100).refine((value) => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value })
    return true
  } catch {
    return false
  }
}, 'Invalid IANA timezone')

const notificationSettingsSchema = z.object({
  email: z.boolean(),
  browser: z.boolean(),
  digest: z.boolean(),
}).strict()

const workspaceSettingsSchema = z.object({
  teamCollaboration: z.boolean(),
  approvalWorkflow: z.boolean(),
  aiContentReview: z.boolean(),
}).strict()

const aiSettingsSchema = z.object({
  defaultModel: aiModelSchema,
  ollamaBaseUrl: ollamaBaseUrlSchema,
}).strict()

export const localSettingsSchema = z.object({
  displayName: displayNameSchema,
  email: emailSchema,
  timezone: timezoneSchema,
  theme: z.enum(['light', 'dark', 'green', 'yellow', 'blue']),
  density: z.enum(['comfortable', 'compact', 'spacious']),
  animation: z.enum(['full', 'reduced', 'none']),
  notifications: notificationSettingsSchema,
  workspace: workspaceSettingsSchema,
  ai: aiSettingsSchema,
  /// Address that receives the events of this workspace.
  webhookUrl: z.string().trim().max(500).nullable().optional().default(null),
}).strict()

export const patchLocalSettingsSchema = z.object({
  displayName: displayNameSchema.optional(),
  email: emailSchema.optional(),
  timezone: timezoneSchema.optional(),
  theme: z.enum(['light', 'dark', 'green', 'yellow', 'blue']).optional(),
  density: z.enum(['comfortable', 'compact', 'spacious']).optional(),
  animation: z.enum(['full', 'reduced', 'none']).optional(),
  notifications: notificationSettingsSchema.partial().optional(),
  workspace: workspaceSettingsSchema.partial().optional(),
  ai: aiSettingsSchema.partial().optional(),
  webhookUrl: z.string().trim().max(500).nullable().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, 'No changes supplied')

export type LocalSettings = z.infer<typeof localSettingsSchema>
export type LocalSettingsPatch = z.infer<typeof patchLocalSettingsSchema>

const MAX_SETTINGS_BYTES = 64 * 1024
const writeQueues = new Map<string, Promise<unknown>>()

export function normalizeOllamaBaseUrl(value: string): string | null {
  const parsed = ollamaBaseUrlSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

export function defaultLocalSettings(user: WorkspaceUser): LocalSettings {
  const configuredBaseUrl = process.env.OLLAMA_BASE_URL?.trim()
  return {
    displayName: user.name?.trim() || 'Local User',
    email: user.email?.trim() || 'local@bolo.local',
    timezone: 'UTC',
    theme: 'dark',
    density: 'comfortable',
    animation: 'full',
    notifications: { email: true, browser: true, digest: true },
    workspace: { teamCollaboration: true, approvalWorkflow: false, aiContentReview: true },
    webhookUrl: null,
    ai: {
      defaultModel: 'ollama-llama3',
      ollamaBaseUrl: (configuredBaseUrl && normalizeOllamaBaseUrl(configuredBaseUrl)) || DEFAULT_OLLAMA_BASE_URL,
    },
  }
}

function getSettingsPath(userId: string): string {
  const safeUserId = createHash('sha256').update(userId).digest('hex')
  return path.join(process.cwd(), 'data', 'settings', `${safeUserId}.json`)
}

async function readSettingsFile(filePath: string, user: WorkspaceUser): Promise<LocalSettings> {
  let contents: string
  try {
    const file = await stat(filePath)
    if (!file.isFile() || file.size > MAX_SETTINGS_BYTES) {
      throw new ApiError('Stored settings are invalid', 500)
    }
    contents = await readFile(filePath, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return defaultLocalSettings(user)
    throw error
  }

  try {
    return localSettingsSchema.parse(JSON.parse(contents))
  } catch {
    throw new ApiError('Stored settings are invalid', 500)
  }
}

async function writeSettingsFile(filePath: string, settings: LocalSettings): Promise<void> {
  const directory = path.dirname(filePath)
  const temporaryPath = path.join(directory, `.${path.basename(filePath)}.${process.pid}.${randomUUID()}.tmp`)
  await mkdir(directory, { recursive: true, mode: 0o700 })
  await chmod(directory, 0o700)

  try {
    await writeFile(temporaryPath, `${JSON.stringify(settings, null, 2)}\n`, {
      encoding: 'utf8',
      flag: 'wx',
      mode: 0o600,
    })
    await chmod(temporaryPath, 0o600)
    await rename(temporaryPath, filePath)
  } catch (error) {
    await unlink(temporaryPath).catch(() => undefined)
    throw error
  }
}

export async function readLocalSettings(user: WorkspaceUser): Promise<LocalSettings> {
  return readSettingsFile(getSettingsPath(user.id), user)
}

export async function updateLocalSettings(
  user: WorkspaceUser,
  patch: LocalSettingsPatch,
): Promise<LocalSettings> {
  const filePath = getSettingsPath(user.id)
  const previous = writeQueues.get(filePath) ?? Promise.resolve()
  const operation = previous.catch(() => undefined).then(async () => {
    const existing = await readSettingsFile(filePath, user)
    const next = localSettingsSchema.parse({
      ...existing,
      ...patch,
      notifications: { ...existing.notifications, ...patch.notifications },
      workspace: { ...existing.workspace, ...patch.workspace },
      ai: { ...existing.ai, ...patch.ai },
      ...(patch.webhookUrl !== undefined ? { webhookUrl: patch.webhookUrl } : {}),
    })
    await writeSettingsFile(filePath, next)
    return next
  })
  writeQueues.set(filePath, operation)

  try {
    return await operation
  } finally {
    if (writeQueues.get(filePath) === operation) writeQueues.delete(filePath)
  }
}

function getHttpOrigin(value: string | undefined): string | null {
  if (!value?.trim()) return null
  try {
    const url = new URL(value.trim())
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.origin : null
  } catch {
    return null
  }
}

export function createSettingsResponse(settings: LocalSettings, requestUrl: string) {
  return {
    settings,
    integrations: {
      ollama: Boolean(normalizeOllamaBaseUrl(settings.ai.ollamaBaseUrl)),
      openai: Boolean(process.env.OPENAI_API_KEY?.trim()),
      anthropic: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
      google: Boolean(process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()),
    },
    appUrl: getHttpOrigin(process.env.APP_URL) || getHttpOrigin(requestUrl) || 'http://localhost:3000',
    storage: {
      type: 'local' as const,
      directory: getLocalStorageDirectory(),
      maxUploadBytes: MAX_UPLOAD_BYTES,
    },
  }
}
