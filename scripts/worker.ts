/**
 * Publishes posts whose schedule is due.
 *
 * Run it next to the app with `npm run worker`. It polls the database for
 * schedules that are due, claims each one so two workers never publish the
 * same post twice, and publishes it through the connected accounts.
 */
import { processDueSchedules } from '../lib/posts'
import { prisma } from '../lib/prisma'

const INTERVAL_MS = Number(process.env.WORKER_INTERVAL_MS ?? 30_000)

async function tick(): Promise<void> {
  try {
    const processed = await processDueSchedules()
    if (processed > 0) {
      console.log(`[worker] published ${processed} scheduled post(s)`)
    }
  } catch (error) {
    console.error('[worker] tick failed', error)
  }
}

async function main(): Promise<void> {
  try {
    process.loadEnvFile('.env')
  } catch {
    // The environment may already be provided by the shell.
  }

  console.log(`[worker] started, polling every ${INTERVAL_MS}ms`)
  await tick()
  setInterval(() => {
    void tick()
  }, INTERVAL_MS)

  const shutdown = () => {
    console.log('[worker] stopping')
    void prisma.$disconnect().finally(() => process.exit(0))
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}

void main()
