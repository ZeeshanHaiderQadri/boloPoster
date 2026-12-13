import { PublishError } from './types'

const REQUEST_TIMEOUT_MS = 30_000

export interface ProviderRequest {
  platform: string
  method?: 'GET' | 'POST'
  headers?: Record<string, string>
  body?: BodyInit | null
  /** Send the token in the `Authorization` header. */
  token?: string
}

export interface ProviderResponse<T = unknown> {
  data: T
  headers: Headers
  status: number
}

/**
 * Performs a provider call and turns anything that is not a success into a
 * PublishError that carries the provider's own message when there is one.
 */
export async function providerFetch<T = unknown>(
  url: string,
  request: ProviderRequest,
): Promise<ProviderResponse<T>> {
  const headers: Record<string, string> = { Accept: 'application/json', ...request.headers }

  if (request.token) headers.Authorization = `Bearer ${request.token}`

  let response: Response
  try {
    response = await fetch(url, {
      method: request.method ?? 'GET',
      headers,
      body: request.body ?? null,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: 'no-store',
    })
  } catch (error) {
    const message = error instanceof Error && error.name === 'TimeoutError'
      ? 'The provider did not respond in time'
      : 'The provider could not be reached'
    throw new PublishError(message)
  }

  const text = await response.text()
  let payload: unknown = null
  if (text) {
    try {
      payload = JSON.parse(text)
    } catch {
      payload = text
    }
  }

  if (!response.ok) {
    throw new PublishError(describeProviderError(request.platform, response.status, payload))
  }

  return { data: payload as T, headers: response.headers, status: response.status }
}

function describeProviderError(platform: string, status: number, payload: unknown): string {
  const detail = extractProviderMessage(payload)
  const suffix = detail ? `: ${detail}` : ''
  if (status === 401 || status === 403) {
    return `${platform} rejected the authorization (${status}). Reconnect the account and try again${suffix}`
  }
  if (status === 429) {
    return `${platform} rate limited the request. Try again later${suffix}`
  }
  return `${platform} returned ${status}${suffix}`
}

function extractProviderMessage(payload: unknown): string | null {
  if (typeof payload === 'string') return payload.slice(0, 240)
  if (!payload || typeof payload !== 'object') return null
  const record = payload as Record<string, unknown>

  for (const key of ['message', 'error_description', 'reason', 'error']) {
    const value = record[key]
    if (typeof value === 'string' && value.trim()) return value.slice(0, 240)
    if (value && typeof value === 'object') {
      const nested = (value as Record<string, unknown>).message
      if (typeof nested === 'string' && nested.trim()) return nested.slice(0, 240)
    }
  }

  const errors = record.errors
  if (Array.isArray(errors) && errors.length) {
    const first = errors[0]
    if (typeof first === 'string') return first.slice(0, 240)
    if (first && typeof first === 'object') {
      const message = (first as Record<string, unknown>).message
      if (typeof message === 'string') return message.slice(0, 240)
    }
  }

  return null
}
