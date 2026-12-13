import { jsonResponse } from '@/lib/api'
import { prisma } from '@/lib/prisma'
import { ensureLocalStorage } from '@/lib/storage'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET() {
  let database: 'ok' | 'error' = 'ok'
  let storage: 'ok' | 'error' = 'ok'

  try {
    await prisma.user.findFirst({ select: { id: true } })
  } catch {
    database = 'error'
  }

  try {
    await ensureLocalStorage()
  } catch {
    storage = 'error'
  }

  const healthy = database === 'ok' && storage === 'ok'
  return jsonResponse(
    { status: healthy ? 'ok' : 'error', database, storage },
    healthy ? 200 : 503
  )
}
