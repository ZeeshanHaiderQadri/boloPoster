import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { apiErrorResponse, jsonResponse, readJsonBody } from '@/lib/api'
import { getProviderContext } from '@/lib/ai/context'
import { generateImage, generateText } from '@/lib/ai/generate'
import { looksLikeReasoning, stripReasoning } from '@/lib/ai/clean'
import { buildSystemPrompt, buildUserPrompt } from '@/lib/ai/prompts'
import { PLATFORM_CATALOG } from '@/lib/platform-catalog'
import { getWorkspaceUser } from '@/lib/workspace'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const generateSchema = z
  .object({
    model: z.string().min(1).max(200),
    prompt: z.string().min(1).max(20_000),
    mode: z.enum(['text', 'image']).default('text'),
    platforms: z.array(z.string().min(1).max(40)).min(1).max(10),
    tone: z.string().trim().max(120).optional(),
    keywords: z.array(z.string().trim().max(60)).max(10).optional(),
  })
  .strict()

const catalogById = new Map(PLATFORM_CATALOG.map((platform) => [platform.id, platform]))

/** Writes one post per selected platform with the model of the workspace. */
export async function POST(request: NextRequest) {
  try {
    const user = await getWorkspaceUser(request)
    const input = await readJsonBody(request, generateSchema)
    const context = await getProviderContext(user)

    if (input.mode === 'image') {
      const platformId = input.platforms[0]
      const platform = catalogById.get(platformId)
      const image = await generateImage({
        modelId: input.model,
        prompt: buildUserPrompt(input.prompt, platform, { tone: input.tone, keywords: input.keywords }),
        context,
      })
      return jsonResponse({
        model: input.model,
        mode: input.mode,
        results: [{ platform: platformId, image }],
      })
    }

    const results = await Promise.all(
      input.platforms.map(async (platformId) => {
        const platform = catalogById.get(platformId)
        try {
          const system = buildSystemPrompt(platform)
          const prompt = buildUserPrompt(input.prompt, platform, { tone: input.tone, keywords: input.keywords })
          const first = await generateText({
            modelId: input.model,
            prompt,
            system,
            maxTokens: 800,
            context,
          })

          const cleaned = stripReasoning(first)
          if (!looksLikeReasoning(cleaned)) {
            return { platform: platformId, content: cleaned }
          }

          // The model handed over its planning instead of the post. Ask again
          // with a shorter request, and give up gracefully if it happens twice.
          const second = await generateText({
            modelId: input.model,
            prompt: `${prompt}\n\nWrite the post now. Output the post and nothing else.`,
            system: `${system} Output the post only.`,
            maxTokens: 800,
            context,
          })
          const retried = stripReasoning(second)
          return { platform: platformId, content: retried || cleaned }
        } catch (error) {
          return {
            platform: platformId,
            error: error instanceof Error ? error.message : 'The model could not write this post',
          }
        }
      }),
    )

    return jsonResponse({ model: input.model, mode: input.mode, results })
  } catch (error) {
    return apiErrorResponse(error)
  }
}
