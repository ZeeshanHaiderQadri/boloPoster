import { NextResponse } from 'next/server'
import { ZodError } from 'zod'

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status = 400,
    /** A machine readable reason, so the client can react to it. */
    public readonly code?: string
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export function jsonResponse(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  })
}

export function apiErrorResponse(error: unknown): NextResponse {
  if (error instanceof ApiError) {
    return jsonResponse({ error: error.message, ...(error.code ? { code: error.code } : {}) }, error.status)
  }

  if (error instanceof ZodError) {
    const issue = error.issues[0]
    const location = issue?.path.length ? `${issue.path.join('.')}: ` : ''
    return jsonResponse({ error: `${location}${issue?.message ?? 'Invalid input'}` }, 400)
  }

  console.error('API request failed')
  return jsonResponse({ error: 'Internal server error' }, 500)
}

export function searchParamsToObject(url: URL): Record<string, string> {
  const result: Record<string, string> = {}
  url.searchParams.forEach((value, key) => {
    result[key] = value
  })
  return result
}

export async function readJsonBody<T>(
  request: Request,
  schema: { parse: (value: unknown) => T }
): Promise<T> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    throw new ApiError('A valid JSON body is required')
  }

  return schema.parse(body)
}
