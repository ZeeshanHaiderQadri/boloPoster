/**
 * Publishes posts whose schedule is due and keeps the numbers fresh.
 *
 * Run it next to the app with `npm run worker`. It polls the database for
 * schedules that are due, claims each one so two workers never publish the
 * same post twice, and publishes it through the connected accounts.
 *
 * Every few minutes it also asks the platforms how their posts are doing, so
 * the dashboard shows live numbers without anybody pressing a button.
 */
import { refreshWorkspace } from '../lib/engagement'
import { processDueSchedules } from '../lib/posts'
import { prisma } from '../lib/prisma'

const INTERVAL_MS = Number(process.env.WORKER_INTERVAL_MS ?? 30_000)

/** How often the platforms are asked for their numbers. */
const ENGAGEMENT_INTERVAL_MS = Number(process.env.WORKER_ENGAGEMENT_INTERVAL_MS ?? 10 * 60_000)

/** How many published posts are read at a time. */
const ENGAGEMENT_BATCH = Number(process.env.WORKER_ENGAGEMENT_BATCH ?? 25)

let lastEngagementAt = 0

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

/**
 * Reads the numbers of what was published.
 *
 * A platform that refuses does not stop the worker, so one broken connection
 * cannot take the publishing down with it.
 */
async function tickEngagement(): Promise<void> {
  const now = Date.now()
  if (now - lastEngagementAt < ENGAGEMENT_INTERVAL_MS) return
  lastEngagementAt = now

  try {
    const users = await prisma.user.findMany({ select: { id: true } })
    for (const user of users) {
      const outcome = await refreshWorkspace(user.id, ENGAGEMENT_BATCH)
      if (outcome.refreshed > 0) {
        console.log(`[worker] read the numbers of ${outcome.refreshed} post(s)`)
      }
    }
  } catch (error) {
    console.error('[worker] reading the numbers failed', error)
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

  setInterval(() => {
    void tickEngagement()
  }, ENGAGEMENT_INTERVAL_MS)

  const shutdown = () => {
    console.log('[worker] stopping')
    void prisma.$disconnect().finally(() => process.exit(0))
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}

void main()
