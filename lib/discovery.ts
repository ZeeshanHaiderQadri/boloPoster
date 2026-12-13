import { prisma } from './prisma'

export interface KnownChat {
  id: string
  name: string
  username?: string
  type?: string
}

/**
 * The chats a credential has opened before.
 *
 * Telegram hands an update out only once, so the chats are remembered here.
 * Without that, the list of a bot disappears the moment the app looks at it
 * once, and the person can never find a chat they already reached.
 */
export async function rememberChats(userId: string, provider: string, chats: KnownChat[]): Promise<void> {
  for (const chat of chats) {
    await prisma.discoveredChat.upsert({
      where: { userId_provider_chatId: { userId, provider, chatId: chat.id } },
      update: { name: chat.name, username: chat.username ?? null, type: chat.type ?? null },
      create: {
        userId,
        provider,
        chatId: chat.id,
        name: chat.name,
        username: chat.username ?? null,
        type: chat.type ?? null,
      },
    })
  }
}

export async function knownChats(userId: string, provider: string): Promise<KnownChat[]> {
  const rows = await prisma.discoveredChat.findMany({
    where: { userId, provider },
    orderBy: { createdAt: 'asc' },
  })
  return rows.map((row) => ({
    id: row.chatId,
    name: row.name ?? row.chatId,
    username: row.username ?? undefined,
    type: row.type ?? undefined,
  }))
}
