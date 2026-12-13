import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { ApiError, apiErrorResponse, jsonResponse, readJsonBody } from '@/lib/api'
import { checkChatAccess } from '@/lib/connectors/quick'
import { prisma } from '@/lib/prisma'
import { getWorkspaceUser } from '@/lib/workspace'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const checkSchema = z.object({ accountId: z.string().min(1).max(64) }).strict()

/**
 * Whether the connected account may post right now. A bot that is not in a
 * channel fails with "bot is not a member of the channel chat" at the moment
 * of the post, which is a confusing way to find out.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await getWorkspaceUser(request)
    const input = await readJsonBody(request, checkSchema)

    const account = await prisma.socialAccount.findFirst({
      where: { id: input.accountId, userId: user.id },
      select: { id: true, provider: true, providerAccountId: true, accessToken: true },
    })
    if (!account) throw new ApiError('Account not found', 404)

    if (account.provider !== 'telegram') {
      return jsonResponse({
        ok: true,
        canPost: true,
        reason: `${account.provider} has no check yet. Try publishing and see what it says.`,
      })
    }

    const result = await checkChatAccess(account.accessToken, account.providerAccountId)
    return jsonResponse(result)
  } catch (error) {
    return apiErrorResponse(error)
  }
}
