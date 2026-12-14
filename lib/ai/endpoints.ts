import { ApiError } from '../api'
import { detectImageCapability, looksLikeImageModel } from './capabilities'
import { prisma } from '../prisma'

export interface AiEndpointRecord {
  id: string
  name: string
  baseUrl: string
  apiKey: string | null
  models: string[]
  /** The models of this endpoint that are known to make pictures. */
  imageModels: string[]
  /**
   * Whether the endpoint has a route for pictures.
   *
   * `null` means nobody has asked yet.
   */
  imageRoute: boolean | null
  enabled: boolean
}

interface StoredModels {
  models: string[]
  imageModels: string[]
  imageRoute: boolean | null
}

/**
 * Reads the stored list of models.
 *
 * The list used to be a plain array of names and still is in older rows, so
 * both shapes are read.
 */
function parseModels(value: string): StoredModels {
  let parsed: unknown
  try {
    parsed = JSON.parse(value)
  } catch {
    return { models: [], imageModels: [], imageRoute: null }
  }

  if (Array.isArray(parsed)) {
    const models = parsed.filter((entry): entry is string => typeof entry === 'string')
    return { models, imageModels: models.filter(looksLikeImageModel), imageRoute: null }
  }

  if (parsed && typeof parsed === 'object') {
    const record = parsed as { models?: unknown; imageModels?: unknown; imageRoute?: unknown }
    const models = Array.isArray(record.models)
      ? record.models.filter((entry): entry is string => typeof entry === 'string')
      : []
    const imageModels = Array.isArray(record.imageModels)
      ? record.imageModels.filter((entry): entry is string => typeof entry === 'string')
      : models.filter(looksLikeImageModel)
    const imageRoute =
      typeof record.imageRoute === 'boolean' ? record.imageRoute : null
    return { models, imageModels, imageRoute }
  }

  return { models: [], imageModels: [], imageRoute: null }
}

export function toEndpointRecord(row: {
  id: string
  name: string
  baseUrl: string
  apiKey: string | null
  models: string
  enabled: boolean
}): AiEndpointRecord {
  const { models, imageModels, imageRoute } = parseModels(row.models)
  return {
    id: row.id,
    name: row.name,
    baseUrl: row.baseUrl,
    apiKey: row.apiKey,
    models,
    imageModels,
    imageRoute,
    enabled: row.enabled,
  }
}

export async function listAiEndpoints(userId: string): Promise<AiEndpointRecord[]> {
  const rows = await prisma.aiEndpoint.findMany({
    where: { userId },
    orderBy: { createdAt: 'asc' },
  })
  return rows.map(toEndpointRecord)
}

/**
 * Asks an endpoint that has never been asked whether it has a picture route.
 *
 * Endpoints that were connected before the app knew about pictures are asked
 * once, and the answer is kept, so the question is not asked again.
 */
export async function probeMissingImageRoutes(records: AiEndpointRecord[]): Promise<AiEndpointRecord[]> {
  const checked: AiEndpointRecord[] = []

  for (const record of records) {
    if (record.imageRoute !== null) {
      checked.push(record)
      continue
    }

    const imageRoute = await probeImageRoute(record.baseUrl, record.apiKey ?? undefined)
    const imageModels = record.imageModels.length
      ? record.imageModels
      : record.models.filter(looksLikeImageModel)

    const stored = JSON.stringify({
      models: record.models,
      imageModels,
      imageRoute,
    })

    await prisma.aiEndpoint
      .update({ where: { id: record.id }, data: { models: stored } })
      .catch(() => undefined)

    checked.push({ ...record, imageModels, imageRoute })
  }

  return checked
}

function normaliseBaseUrl(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, '')
  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    throw new ApiError('The address of the endpoint is not a valid url', 400)
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new ApiError('The address of the endpoint has to start with http:// or https://', 400)
  }
  return trimmed
}

/**
 * Whether an endpoint has a route for pictures.
 *
 * A router that serves a hundred models does not say which of them draw, but
 * it does answer on the picture route. Asking with a model that cannot exist
 * is cheap and tells the answer without drawing anything.
 */
export async function probeImageRoute(baseUrl: string, apiKey?: string): Promise<boolean> {
  const url = `${baseUrl.replace(/\/$/, '')}/images/generations`
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (apiKey?.trim()) headers.Authorization = `Bearer ${apiKey.trim()}`

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ model: '__bolo_probe__', prompt: 'probe' }),
      signal: AbortSignal.timeout(20_000),
      cache: 'no-store',
    })
    // The answer is a refusal, which still means the route is there.
    if (response.status === 404 || response.status === 405) return false
    await response.text()
    return true
  } catch {
    return false
  }
}

/**
 * Asks an OpenAI compatible endpoint for the models it serves. This is also
 * the check that tells the user whether the address and the key work.
 *
 * What the endpoint says about each model is kept, because a router that
 * knows which of its models draw says so in the answer.
 */
export async function listEndpointModels(
  baseUrl: string,
  apiKey?: string,
): Promise<{ models: string[]; imageModels: string[]; imageRoute: boolean }> {
  const url = `${baseUrl.replace(/\/$/, '')}/models`
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (apiKey?.trim()) headers.Authorization = `Bearer ${apiKey.trim()}`

  let response: Response
  try {
    response = await fetch(url, { headers, signal: AbortSignal.timeout(15_000), cache: 'no-store' })
  } catch {
    throw new ApiError('The endpoint could not be reached', 502)
  }

  const text = await response.text()
  let payload: any = null
  if (text) {
    try {
      payload = JSON.parse(text)
    } catch {
      payload = text
    }
  }

  if (!response.ok) {
    const detail = payload?.error?.message || payload?.message || ''
    throw new ApiError(detail || `The endpoint returned ${response.status}`, 502)
  }

  const list = Array.isArray(payload?.data) ? payload.data : []
  const models: string[] = []
  const imageModels: string[] = []

  for (const entry of list) {
    const id = entry?.id
    if (typeof id !== 'string' || !id.length) continue
    models.push(id)
    if (detectImageCapability(entry) === true || looksLikeImageModel(id)) {
      imageModels.push(id)
    }
  }

  if (!models.length) {
    throw new ApiError('The endpoint answered but reported no models', 502)
  }

  const imageRoute = await probeImageRoute(baseUrl, apiKey)
  return { models, imageModels, imageRoute }
}

export async function saveAiEndpoint(input: {
  userId: string
  name: string
  baseUrl: string
  apiKey?: string
}): Promise<AiEndpointRecord> {
  const name = input.name.trim()
  if (!name) throw new ApiError('Give the endpoint a name', 400)
  const baseUrl = normaliseBaseUrl(input.baseUrl)

  const { models, imageModels, imageRoute } = await listEndpointModels(baseUrl, input.apiKey)

  const existing = await prisma.aiEndpoint.findFirst({
    where: { userId: input.userId, baseUrl },
    select: { id: true },
  })

  const stored = JSON.stringify({ models, imageModels, imageRoute })

  const saved = existing
    ? await prisma.aiEndpoint.update({
        where: { id: existing.id },
        data: {
          name,
          apiKey: input.apiKey?.trim() || null,
          models: stored,
          enabled: true,
        },
      })
    : await prisma.aiEndpoint.create({
        data: {
          userId: input.userId,
          name,
          baseUrl,
          apiKey: input.apiKey?.trim() || null,
          models: stored,
        },
      })

  return toEndpointRecord(saved)
}

export async function removeAiEndpoint(userId: string, id: string): Promise<void> {
  const result = await prisma.aiEndpoint.deleteMany({ where: { id, userId } })
  if (result.count === 0) throw new ApiError('Endpoint not found', 404)
}
