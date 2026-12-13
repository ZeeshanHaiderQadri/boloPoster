import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { ApiError, apiErrorResponse, jsonResponse, readJsonBody } from '@/lib/api'
import { discoverTelegramChats } from '@/lib/connectors/quick'
import { knownChats, rememberChats } from '@/lib/discovery'
import { PublishError } from '@/lib/publish/types'
import { getWorkspaceUser } from '@/lib/workspace'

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
    const user = await getWorkspaceUser(request)
    const found = await discoverTelegramChats(input.token)
    if (found.length) await rememberChats(user.id, 'telegram', found)

    // What was found before is kept, so the list never empties itself.
    const chats = await knownChats(user.id, 'telegram')
    return jsonResponse({ chats })
  } catch (error) {
    if (error instanceof PublishError) return apiErrorResponse(new ApiError(error.message, 422))
    return apiErrorResponse(error)
  }
}
