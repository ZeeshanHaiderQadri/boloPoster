import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { listPlatformConfigurationStatuses } from '../../../lib/oauth/client'
import { prisma } from '../../../lib/prisma'
import { resourceIdSchema } from '../../../lib/validation'
import { getWorkspaceUser } from '../../../lib/workspace'
import { PLATFORM_CATALOG } from '../../../src/lib/platform-catalog'

const accountSelect = {
  id: true,
  provider: true,
  providerAccountId: true,
  accountName: true,
  accountHandle: true,
  tokenContext: true,
  pageId: true,
  scope: true,
  expiresAt: true,
  createdAt: true,
  updatedAt: true,
} as const

const deleteQuerySchema = z.object({ id: resourceIdSchema }).strict()

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store')

  try {
    const user = await getWorkspaceUser(req, res)

    if (req.method === 'GET') {
      const accounts = await prisma.socialAccount.findMany({
        where: { userId: user.id },
        select: accountSelect,
        orderBy: { createdAt: 'desc' },
      })
      return res.status(200).json({
        accounts: accounts.map((account) => ({
          id: account.id,
          provider: account.provider,
          providerAccountId: account.providerAccountId,
          accountName: account.accountName,
          accountHandle: account.accountHandle,
          accountContext: account.tokenContext,
          scope: account.scope,
          expiresAt: account.expiresAt ? account.expiresAt.toISOString() : null,
          createdAt: account.createdAt.toISOString(),
          updatedAt: account.updatedAt.toISOString(),
        })),
        platforms: listPlatformConfigurationStatuses(PLATFORM_CATALOG.map((platform) => platform.id)),
      })
    }

    if (req.method === 'DELETE') {
      const query = deleteQuerySchema.parse(req.query)
      const result = await prisma.socialAccount.deleteMany({
        where: { id: query.id, userId: user.id },
      })
      if (result.count === 0) return res.status(404).json({ error: 'Account not found' })
      return res.status(200).json({ success: true })
    }

    res.setHeader('Allow', 'GET, DELETE')
    return res.status(405).json({ error: 'Method not allowed' })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.issues[0]?.message ?? 'Invalid input' })
    }
    console.error('OAuth accounts request failed')
    return res.status(500).json({ error: 'Internal server error' })
  }
}
