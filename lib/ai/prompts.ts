/**
 * Turns one idea into a post that fits the platform it is going to.
 *
 * The character limit and the tone come from the platform catalog, so a post
 * written for X is short and direct while the same idea for LinkedIn reads
 * like a professional announcement.
 */

export interface PlatformPrompt {
  id: string
  name: string
  limits: string
  description: string
}

const PLATFORM_GUIDANCE: Record<string, string> = {
  x: 'Open with a strong hook in the first line. One idea per post. No hashtags unless they add reach.',
  instagram: 'Warm and visual. Use line breaks and a clear call to action. A few relevant hashtags.',
  linkedin: 'Professional and specific. Lead with the insight, then the detail, then the takeaway.',
  threads: 'Conversational and short. One clear thought that invites a reply.',
  facebook: 'Readable and friendly. A short story or update that works on its own.',
  tiktok: 'Hook first, then the payoff. Keep it punchy and vertical in spirit.',
  youtube: 'A clear title and a description that tells people what they get.',
  pinterest: 'A short, searchable title and a description with the keywords people look for.',
  reddit: 'Community first. Plain language, no marketing tone, answer the actual question.',
}

export function parseCharacterLimit(limits: string): number | null {
  const match = /([\d,]+)\s+char/i.exec(limits)
  if (!match) return null
  const value = Number(match[1].replace(/,/g, ''))
  return Number.isFinite(value) && value > 0 ? value : null
}

export function buildSystemPrompt(platform?: PlatformPrompt): string {
  const base = [
    'You are a social media writer for a professional team.',
    'Write the post itself and nothing else: no preamble, no explanation, no quotes around the text, no markdown headers.',
    'Never show your planning, reasoning, analysis or counting. The answer is the post and only the post.',
    'Return plain text that can be pasted straight into the platform.',
  ]
  if (!platform) return base.join(' ')

  const limit = parseCharacterLimit(platform.limits)
  const guidance = PLATFORM_GUIDANCE[platform.id]

  const parts = [...base]
  if (limit) parts.push(`Keep it under ${limit} characters.`)
  if (guidance) parts.push(guidance)

  return parts.join(' ')
}

export function buildUserPrompt(
  topic: string,
  platform?: PlatformPrompt,
  options: { tone?: string; keywords?: string[] } = {},
): string {
  const lines = [`Write a post for ${platform?.name ?? 'a social platform'}.`, '', `The idea: ${topic}`]

  if (options.tone) lines.push(`Tone: ${options.tone}.`)
  if (options.keywords?.length) lines.push(`Work in these keywords: ${options.keywords.join(', ')}.`)
  if (platform?.description) lines.push(`What the platform is for: ${platform.description}`)

  const limit = platform ? parseCharacterLimit(platform.limits) : null
  if (limit) lines.push(`Hard limit: ${limit} characters including spaces.`)
  lines.push('Output the post text only. No analysis, no planning, no counting.')

  return lines.join('\n')
}
