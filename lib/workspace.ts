import type { NextApiRequest, NextApiResponse } from 'next'
import type { NextRequest } from 'next/server'
import type { Session, User } from 'next-auth'
import { getServerSession } from 'next-auth/next'
import { authOptions } from '../pages/api/auth/[...nextauth]'
import { prisma } from './prisma'

const LOCAL_EMAIL = 'local@bolo.local'

const safeUserSelect = {
  id: true,
  email: true,
  name: true,
  image: true,
} as const

export type WorkspaceUser = Pick<User, 'id' | 'email' | 'name' | 'image'>
export type WorkspaceRequest = NextRequest | NextApiRequest

/**
 * The single local workspace that is used when nobody is signed in, for
 * example by the MCP server and the command line agent.
 */
export async function getLocalWorkspaceUser(): Promise<WorkspaceUser> {
  return prisma.user.upsert({
    where: { email: LOCAL_EMAIL },
    update: {},
    create: {
      email: LOCAL_EMAIL,
      name: 'Local Workspace',
    },
    select: safeUserSelect,
  })
}

/**
 * Resolves the signed-in user's database record, or the stable local workspace.
 * Passing a Pages API response lets NextAuth refresh its session cookie.
 */
export async function getWorkspaceUser(
  request?: WorkspaceRequest,
  response?: NextApiResponse
): Promise<WorkspaceUser> {
  let session: Session | null = null

  try {
    session = response
      ? await getServerSession(request as NextApiRequest, response, authOptions)
      : await getServerSession(authOptions)
  } catch (error) {
    // Local-first mode must remain usable if optional authentication is misconfigured.
    console.error('Workspace session lookup failed; using local workspace')
  }

  if (session?.user?.id) {
    return prisma.user.upsert({
      where: { id: session.user.id },
      update: {
        name: session.user.name ?? undefined,
        image: session.user.image ?? undefined,
      },
      create: {
        id: session.user.id,
        email: session.user.email ?? `${session.user.id}@local.bolo`,
        name: session.user.name,
        image: session.user.image,
      },
      select: safeUserSelect,
    })
  }

  return getLocalWorkspaceUser()
}
