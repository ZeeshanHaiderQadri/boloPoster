import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { apiErrorResponse, jsonResponse, readJsonBody } from '@/lib/api'
import { listAiEndpoints, removeAiEndpoint, saveAiEndpoint } from '@/lib/ai/endpoints'
import { getWorkspaceUser } from '@/lib/workspace'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const saveSchema = z
  .object({
    name: z.string().min(1).max(80),
    baseUrl: z.string().min(1).max(500),
    apiKey: z.string().trim().max(500).optional(),
  })
  .strict()

const removeSchema = z.object({ id: z.string().min(1).max(64) }).strict()

/** The OpenAI compatible endpoints of the workspace. */
export async function GET(request: NextRequest) {
  try {
    const user = await getWorkspaceUser(request)
    const endpoints = await listAiEndpoints(user.id)
    return jsonResponse({
      endpoints: endpoints.map((endpoint) => ({
        id: endpoint.id,
        name: endpoint.name,
        baseUrl: endpoint.baseUrl,
        hasKey: Boolean(endpoint.apiKey),
        models: endpoint.models,
        enabled: endpoint.enabled,
      })),
    })
  } catch (error) {
    return apiErrorResponse(error)
  }
}

/**
 * Connects an OpenAI compatible endpoint. The address and the key are
 * checked against the endpoint before it is stored, so a wrong address is
 * reported right away.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await getWorkspaceUser(request)
    const input = await readJsonBody(request, saveSchema)
    const endpoint = await saveAiEndpoint({
      userId: user.id,
      name: input.name,
      baseUrl: input.baseUrl,
      apiKey: input.apiKey,
    })
    return jsonResponse({
      endpoint: {
        id: endpoint.id,
        name: endpoint.name,
        baseUrl: endpoint.baseUrl,
        hasKey: Boolean(endpoint.apiKey),
        models: endpoint.models,
      },
    }, 201)
  } catch (error) {
    return apiErrorResponse(error)
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await getWorkspaceUser(request)
    const input = removeSchema.parse(await request.json())
    await removeAiEndpoint(user.id, input.id)
    return jsonResponse({ id: input.id })
  } catch (error) {
    return apiErrorResponse(error)
  }
}
