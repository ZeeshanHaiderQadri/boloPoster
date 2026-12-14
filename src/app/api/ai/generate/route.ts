import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { apiErrorResponse, jsonResponse, readJsonBody } from '@/lib/api'
import { looksLikeReasoning, stripReasoning } from '@/lib/ai/clean'
import { getProviderContext } from '@/lib/ai/context'
import { generateImage, generateText } from '@/lib/ai/generate'
import { buildHtmlPrompt, looksLikeHtml, sanitizeHtml } from '@/lib/ai/html'
import { buildSystemPrompt, buildUserPrompt } from '@/lib/ai/prompts'
import { storeDrawnPicture } from '@/lib/files'
import { PLATFORM_CATALOG } from '@/lib/platform-catalog'
import { getWorkspaceUser } from '@/lib/workspace'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const generateSchema = z
  .object({
    model: z.string().min(1).max(200),
    prompt: z.string().min(1).max(20_000),
    /** post, text, image or html. */
    mode: z.enum(['post', 'text', 'image', 'html']).default('post'),
    platforms: z.array(z.string().min(1).max(40)).min(1).max(10),
    tone: z.string().trim().max(120).optional(),
    keywords: z.array(z.string().trim().max(60)).max(10).optional(),
    /** Image of the post, from the library or an address. */
    imageUrl: z.string().trim().max(2048).optional(),
    /** Put the text over the image. */
    wrapText: z.boolean().optional(),
    /** Where the text sits on the image. */
    wrapPosition: z.enum(['top', 'center', 'bottom']).optional(),
  })
  .strict()

const catalogById = new Map(PLATFORM_CATALOG.map((platform) => [platform.id, platform]))

/** Writes a post for every platform that was chosen. */
export async function POST(request: NextRequest) {
  try {
    const user = await getWorkspaceUser(request)
    const input = await readJsonBody(request, generateSchema)
    const context = await getProviderContext(user)

    if (input.mode === 'html') {
      const platform = catalogById.get(input.platforms[0])
      const raw = await generateText({
        modelId: input.model,
        prompt: buildHtmlPrompt(input.prompt, platform),
        system: 'You write html documents for social posts. You return html and nothing else.',
        maxTokens: 2000,
        context,
      })
      const html = sanitizeHtml(raw)
      return jsonResponse({
        model: input.model,
        mode: input.mode,
        results: [{ platform: input.platforms[0], html, isHtml: looksLikeHtml(html) }],
      })
    }

    if (input.mode === 'image') {
      const platformId = input.platforms[0]
      const platform = catalogById.get(platformId)
      const drawn = await generateImage({
        modelId: input.model,
        prompt: buildUserPrompt(input.prompt, platform, { tone: input.tone, keywords: input.keywords }),
        context,
      })

      // The picture is kept in the library, because the publisher has to be
      // able to pick it up again when the post goes out.
      const stored = await storeDrawnPicture(user.id, drawn, 'drawn picture')
      return jsonResponse({
        model: input.model,
        mode: input.mode,
        results: [{ platform: platformId, image: { url: stored.url, mimeType: stored.mimeType } }],
      })
    }

    // A post with text, and the image that goes with it.
    const textResults = await Promise.all(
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

    const image = input.mode === 'post' && input.imageUrl
      ? { url: input.imageUrl, mimeType: 'image/jpeg' }
      : null

    return jsonResponse({
      model: input.model,
      mode: input.mode,
      image,
      wrapText: input.wrapText ?? false,
      wrapPosition: input.wrapPosition ?? 'center',
      results: textResults,
    })
  } catch (error) {
    return apiErrorResponse(error)
  }
}
