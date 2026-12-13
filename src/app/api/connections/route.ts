import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { ApiError, apiErrorResponse, jsonResponse, readJsonBody } from '@/lib/api'
import { getQuickConnector, QUICK_CONNECTORS } from '@/lib/connectors/quick'
import { knownChats, rememberChats } from '@/lib/discovery'
import { PublishError } from '@/lib/publish/types'
import { prisma } from '@/lib/prisma'
import { getWorkspaceUser } from '@/lib/workspace'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const connectSchema = z
  .object({
    platform: z.string().min(1).max(40),
    values: z.record(z.string().max(2000)).refine((values) => Object.keys(values).length > 0, 'Nothing was filled in'),
  })
  .strict()

/** The platforms that are connected with a credential instead of a redirect. */
export async function GET() {
  try {
    return jsonResponse({
      connectors: QUICK_CONNECTORS.map((connector) => ({
        platform: connector.platform,
        name: connector.name,
        requirement: connector.requirement,
        guide: connector.guide,
        steps: connector.steps,
        docs: connector.docs,
        fields: connector.fields,
      })),
    })
  } catch (error) {
    return apiErrorResponse(error)
  }
}

/**
 * Connects a platform with the credential the user pasted. The credential is
 * checked against the platform before it is stored, so a wrong token is
 * reported right away instead of failing at the first post.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await getWorkspaceUser(request)
    const input = await readJsonBody(request, connectSchema)
    const connector = getQuickConnector(input.platform)
    if (!connector) return jsonResponse({ error: 'This platform is not connected with a credential' }, 400)

    let accounts
    try {
      const known = await knownChats(user.id, connector.platform)
      accounts = await connector.resolve(input.values, { knownChats: known })
    } catch (error) {
      // The reason the platform gave is the answer the user needs.
      if (error instanceof PublishError) throw new ApiError(error.message, 422, error.code)
      throw error
    }
    const secret = input.values[connector.secretField]?.trim()
    if (!secret) return jsonResponse({ error: 'The credential is missing' }, 400)

    const config: Record<string, string> = {}
    for (const [key, value] of Object.entries(input.values)) {
      if (key === connector.secretField) continue
      if (typeof value === 'string' && value.trim()) config[key] = value.trim()
    }

    // One credential can open several accounts. A bot that administers three
    // channels becomes three targets at once.
    await rememberChats(
      user.id,
      connector.platform,
      accounts.map((account) => ({
        id: account.providerAccountId,
        name: account.name ?? account.providerAccountId,
        username: account.handle,
      })),
    )

    const connections = []
    for (const account of accounts) {
      const connection = await prisma.socialAccount.upsert({
        where: {
          provider_providerAccountId: {
            provider: connector.platform,
            providerAccountId: account.providerAccountId,
          },
        },
        update: {
          accessToken: secret,
          tokenContext: 'key',
          config: JSON.stringify(config),
          accountName: account.name ?? null,
          accountHandle: account.handle ?? null,
          expiresAt: null,
        },
        create: {
          userId: user.id,
          provider: connector.platform,
          providerAccountId: account.providerAccountId,
          accessToken: secret,
          tokenContext: 'key',
          config: JSON.stringify(config),
          accountName: account.name ?? null,
          accountHandle: account.handle ?? null,
          expiresAt: null,
        },
        select: { id: true, provider: true, accountName: true, accountHandle: true },
      })
      connections.push(connection)
    }

    return jsonResponse({ connections, count: connections.length }, 201)
  } catch (error) {
    return apiErrorResponse(error)
  }
}
