/**
 * The tools the Bolo Poster MCP server exposes.
 *
 * They are kept apart from the transport so they can be inspected and tested
 * without starting a server.
 */
import { z } from 'zod'
import { touchAgentConnection } from '../lib/agents/store'
import { refreshPost, refreshWorkspace, summary } from '../lib/engagement'
import { createPost, listPosts, publishPost, schedulePost } from '../lib/posts'
import { prisma } from '../lib/prisma'
import { decodeStringArray } from '../lib/validation'
import { getLocalWorkspaceUser } from '../lib/workspace'

export interface McpTool {
  name: string
  description: string
  inputSchema: Record<string, unknown>
  handler: (args: Record<string, unknown>) => Promise<unknown>
}

export const tools: McpTool[] = [
  {
    name: 'social_list_accounts',
    description: 'List the social accounts connected to this workspace.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async handler() {
      const user = await getLocalWorkspaceUser()
      const accounts = await prisma.socialAccount.findMany({
        where: { userId: user.id },
        select: {
          id: true,
          provider: true,
          accountName: true,
          accountHandle: true,
          tokenContext: true,
          expiresAt: true,
        },
        orderBy: { createdAt: 'asc' },
      })
      return {
        accounts: accounts.map((account) => ({
          id: account.id,
          provider: account.provider,
          account_name: account.accountName,
          account_handle: account.accountHandle,
          context: account.tokenContext,
          expires_at: account.expiresAt ? account.expiresAt.toISOString() : null,
        })),
      }
    },
  },
  {
    name: 'social_list_posts',
    description: 'List recent posts with the state of every delivery.',
    inputSchema: {
      type: 'object',
      properties: { limit: { type: 'integer', minimum: 1, maximum: 100 } },
      additionalProperties: false,
    },
    async handler(args) {
      const limit = z.object({ limit: z.number().int().min(1).max(100).optional() })
        .parse(args)
        .limit ?? 20
      const user = await getLocalWorkspaceUser()
      const posts = await listPosts(user.id, limit)
      return {
        posts: posts.map((post) => ({
          id: post.id,
          content: post.content,
          status: post.status,
          scheduled_at: post.schedule ? post.schedule.scheduledAt.toISOString() : null,
          media_urls: decodeStringArray(post.mediaUrls),
          deliveries: post.deliveries.map((delivery) => ({
            platform: delivery.platform,
            status: delivery.status,
            account: delivery.socialAccount.accountHandle ?? delivery.socialAccount.accountName,
            external_url: delivery.externalUrl,
            error: delivery.error,
          })),
        })),
      }
    },
  },
  {
    name: 'social_create_post',
    description:
      'Create a post for one or more connected accounts. Pass scheduled_at to schedule it, leave it out to keep it as a draft.',
    inputSchema: {
      type: 'object',
      properties: {
        content: { type: 'string', description: 'The text of the post' },
        account_ids: {
          type: 'array',
          items: { type: 'string' },
          description: 'Ids from social_list_accounts',
        },
        media_urls: { type: 'array', items: { type: 'string' } },
        scheduled_at: { type: 'string', description: 'ISO timestamp for a scheduled post' },
      },
      required: ['content', 'account_ids'],
      additionalProperties: false,
    },
    async handler(args) {
      const input = z
        .object({
          content: z.string().max(20_000),
          account_ids: z.array(z.string().min(1)).min(1).max(20),
          media_urls: z.array(z.string()).max(10).optional(),
          scheduled_at: z.string().datetime().optional(),
        })
        .parse(args)

      const user = await getLocalWorkspaceUser()
      const post = await createPost({
        userId: user.id,
        content: input.content,
        mediaUrls: input.media_urls ?? [],
        accountIds: input.account_ids,
        scheduledAt: input.scheduled_at ? new Date(input.scheduled_at) : null,
      })

      return { post_id: post.id, status: post.status, deliveries: post.deliveries.length }
    },
  },
  {
    name: 'social_post_now',
    description: 'Publish a post immediately through every account it was addressed to.',
    inputSchema: {
      type: 'object',
      properties: { post_id: { type: 'string' } },
      required: ['post_id'],
      additionalProperties: false,
    },
    async handler(args) {
      const input = z.object({ post_id: z.string().min(1) }).parse(args)
      const user = await getLocalWorkspaceUser()
      const outcome = await publishPost(input.post_id, user.id)
      return {
        post_id: outcome.postId,
        published: outcome.published,
        failed: outcome.failed,
        deliveries: outcome.deliveries.map((delivery) => ({
          platform: delivery.platform,
          status: delivery.status,
          external_url: delivery.externalUrl,
          error: delivery.error,
        })),
      }
    },
  },
  {
    name: 'social_schedule_post',
    description: 'Schedule an existing post for a later moment.',
    inputSchema: {
      type: 'object',
      properties: {
        post_id: { type: 'string' },
        scheduled_at: { type: 'string', description: 'ISO timestamp' },
      },
      required: ['post_id', 'scheduled_at'],
      additionalProperties: false,
    },
    async handler(args) {
      const input = z
        .object({ post_id: z.string().min(1), scheduled_at: z.string().datetime() })
        .parse(args)
      const user = await getLocalWorkspaceUser()
      const post = await schedulePost(input.post_id, user.id, new Date(input.scheduled_at))
      return {
        post_id: post.id,
        status: post.status,
        scheduled_at: post.schedule?.scheduledAt.toISOString() ?? null,
      }
    },
  },
  {
    name: 'social_get_engagement',
    description:
      'Read the live numbers of the published posts: likes, comments, shares and views, as they stand now. Reads the platforms again before answering.',
    inputSchema: {
      type: 'object',
      properties: {
        post_id: { type: 'string', description: 'Only read this one post. Leave it out for the whole workspace.' },
      },
      additionalProperties: false,
    },
    async handler(args) {
      const input = z.object({ post_id: z.string().min(1).optional() }).parse(args)
      const user = await getLocalWorkspaceUser()

      if (input.post_id) {
        const outcome = await refreshPost(input.post_id, user.id)
        return {
          post_id: input.post_id,
          refreshed: outcome.refreshed,
          failed: outcome.failed,
          deliveries: outcome.deliveries,
        }
      }

      const outcome = await refreshWorkspace(user.id)
      return { ...outcome, engagement: await summary(user.id) }
    },
  },
  {
    name: 'social_list_schedules',
    description: 'List the posts that are scheduled and when they go out.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async handler() {
      const user = await getLocalWorkspaceUser()
      const schedules = await prisma.schedule.findMany({
        where: { userId: user.id },
        include: { post: { select: { id: true, content: true, status: true } } },
        orderBy: { scheduledAt: 'asc' },
        take: 50,
      })
      return {
        schedules: schedules.map((schedule) => ({
          id: schedule.id,
          post_id: schedule.postId,
          content: schedule.post?.content ?? null,
          scheduled_at: schedule.scheduledAt.toISOString(),
          status: schedule.status,
        })),
      }
    },
  },
]

/**
 * Runs a tool and records the agent that used the workspace.
 */
export async function callTool(name: string, args: Record<string, unknown>): Promise<unknown> {
  const tool = tools.find((entry) => entry.name === name)
  if (!tool) throw new Error(`Unknown tool: ${name}`)

  const user = await getLocalWorkspaceUser()
  const agentId = process.env.BOLO_AGENT_ID?.trim()
  if (agentId) await touchAgentConnection(user.id, agentId)

  return tool.handler(args)
}
