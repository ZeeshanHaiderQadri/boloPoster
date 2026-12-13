import { readLocalSettings } from './local-settings'
import { prisma } from './prisma'

export interface WebhookEvent {
  event: string
  postId: string
  platform: string
  accountId: string
  externalId?: string
  externalUrl?: string
  content?: string
}

/**
 * Sends an event of the workspace to the address in the settings. A webhook
 * that is unreachable never breaks a post, it is only reported.
 */
export async function dispatchWebhook(userId: string, event: WebhookEvent): Promise<void> {
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, name: true, image: true },
    })
    if (!user) return

    const settings = await readLocalSettings(user)
    const url = settings.webhookUrl?.trim()
    if (!url) return

    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...event, at: new Date().toISOString() }),
      signal: AbortSignal.timeout(10_000),
      cache: 'no-store',
    })
  } catch (error) {
    console.error('Webhook delivery failed')
  }
}
