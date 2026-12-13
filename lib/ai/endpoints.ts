import { ApiError } from '../api'
import { prisma } from '../prisma'

export interface AiEndpointRecord {
  id: string
  name: string
  baseUrl: string
  apiKey: string | null
  models: string[]
  enabled: boolean
}

function parseModels(value: string): string[] {
  try {
    const parsed: unknown = JSON.parse(value)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((entry): entry is string => typeof entry === 'string')
  } catch {
    return []
  }
}

export function toEndpointRecord(row: {
  id: string
  name: string
  baseUrl: string
  apiKey: string | null
  models: string
  enabled: boolean
}): AiEndpointRecord {
  return {
    id: row.id,
    name: row.name,
    baseUrl: row.baseUrl,
    apiKey: row.apiKey,
    models: parseModels(row.models),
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
 * Asks an OpenAI compatible endpoint for the models it serves. This is also
 * the check that tells the user whether the address and the key work.
 */
export async function listEndpointModels(baseUrl: string, apiKey?: string): Promise<string[]> {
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
  const models = list
    .map((entry: { id?: string }) => entry?.id)
    .filter((id: unknown): id is string => typeof id === 'string' && id.length > 0)

  if (!models.length) {
    throw new ApiError('The endpoint answered but reported no models', 502)
  }
  return models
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

  const models = await listEndpointModels(baseUrl, input.apiKey)

  const existing = await prisma.aiEndpoint.findFirst({
    where: { userId: input.userId, baseUrl },
    select: { id: true },
  })

  const saved = existing
    ? await prisma.aiEndpoint.update({
        where: { id: existing.id },
        data: { name, apiKey: input.apiKey?.trim() || null, models: JSON.stringify(models), enabled: true },
      })
    : await prisma.aiEndpoint.create({
        data: {
          userId: input.userId,
          name,
          baseUrl,
          apiKey: input.apiKey?.trim() || null,
          models: JSON.stringify(models),
        },
      })

  return toEndpointRecord(saved)
}

export async function removeAiEndpoint(userId: string, id: string): Promise<void> {
  const result = await prisma.aiEndpoint.deleteMany({ where: { id, userId } })
  if (result.count === 0) throw new ApiError('Endpoint not found', 404)
}
