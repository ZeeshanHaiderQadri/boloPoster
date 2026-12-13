import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { ApiError, apiErrorResponse, jsonResponse, readJsonBody } from '@/lib/api'
import { discoverTelegramChats } from '@/lib/connectors/quick'
import { PublishError } from '@/lib/publish/types'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const discoverSchema = z
  .object({
    platform: z.string().min(1).max(40),
    token: z.string().min(1).max(300),
  })
  .strict()

/** The chats an account can already reach, so nobody has to look up an id. */
export async function POST(request: NextRequest) {
  try {
    const input = await readJsonBody(request, discoverSchema)
    if (input.platform !== 'telegram') {
      throw new ApiError('Only Telegram can list its chats for now', 400)
    }
    const chats = await discoverTelegramChats(input.token)
    return jsonResponse({ chats })
  } catch (error) {
    if (error instanceof PublishError) return apiErrorResponse(new ApiError(error.message, 422))
    return apiErrorResponse(error)
  }
}
