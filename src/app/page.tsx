'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowLeft, ArrowRight, Layers, Plus, AlertCircle, RefreshCw, Eye, Heart, MessageCircle, Share2 } from 'lucide-react'
import clsx from 'clsx'
import { PLATFORM_CATALOG } from '@/lib/platform-catalog'

type PostStatus = 'published' | 'scheduled' | 'draft' | 'failed'

interface Delivery {
  id: string
  platform: string
  status: string
  externalUrl: string | null
  error: string | null
  accountName: string | null
  accountHandle: string | null
  likes: number | null
  comments: number | null
  shares: number | null
  views: number | null
  engagementAt: string | null
}

interface Post {
  id: string
  content: string
  status: PostStatus
  rawStatus: string
  scheduledAt: string | null
  publishedAt: string | null
  createdAt: string
  deliveries: Delivery[]
}

interface PlatformRow {
  id: string
  name: string
  accent: string
  posts: Post[]
}

interface EngagementPlatform {
  platform: string
  likes: number
  comments: number
  shares: number
  views: number
  tracked: number
}

interface EngagementSummary {
  likes: number
  comments: number
  shares: number
  views: number
  tracked: number
  untracked: number
  refreshedAt: string | null
  byPlatform: EngagementPlatform[]
}

const PLATFORM_META = new Map(PLATFORM_CATALOG.map((platform) => [platform.id, platform]))

const STATUS_META: Record<PostStatus, { label: string; color: string; bg: string }> = {
  published: { label: 'Published', color: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/30' },
  scheduled: { label: 'Scheduled', color: 'text-amber-400', bg: 'bg-amber-500/10 border-amber-500/30' },
  draft: { label: 'Draft', color: 'text-gray-400', bg: 'bg-gray-500/10 border-gray-500/30' },
  failed: { label: 'Failed', color: 'text-red-400', bg: 'bg-red-500/10 border-red-500/30' },
}

function toStatus(raw: string): PostStatus {
  if (raw === 'PUBLISHED') return 'published'
  if (raw === 'SCHEDULED' || raw === 'PUBLISHING') return 'scheduled'
  if (raw === 'FAILED' || raw === 'PARTIAL') return 'failed'
  return 'draft'
}

function accentOf(platform: string): string {
  return PLATFORM_META.get(platform)?.accent ?? '#3f3f46'
}

function nameOf(platform: string): string {
  return PLATFORM_META.get(platform)?.name ?? platform
}

function TileArtwork({ accent }: { accent: string }) {
  const backgroundImage = `radial-gradient(circle at 30% 25%, ${accent}, transparent 55%), linear-gradient(160deg, #0a0a0f, #050507)`
  return <div className="tile-artwork absolute inset-0" style={{ backgroundImage }} />
}

function StatusChip({ status }: { status: PostStatus }) {
  const meta = STATUS_META[status] ?? STATUS_META.draft
  return <span className={clsx('px-2 py-0.5 rounded-full border text-[10px] font-medium uppercase tracking-wide', meta.bg, meta.color)}>{meta.label}</span>
}

function whenLabel(post: Post): string {
  if (post.status === 'scheduled' && post.scheduledAt) {
    return new Date(post.scheduledAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  }
  if (post.publishedAt) {
    return new Date(post.publishedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  }
  return new Date(post.createdAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function formatCount(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`
  return String(value)
}

/** The counters of one delivery, when the platform reported any. */
function deliveryNumbers(delivery: Delivery): { label: string; value: number }[] | null {
  const numbers: { label: string; value: number }[] = []
  if (delivery.likes !== null) numbers.push({ label: 'likes', value: delivery.likes })
  if (delivery.comments !== null) numbers.push({ label: 'comments', value: delivery.comments })
  if (delivery.shares !== null) numbers.push({ label: 'shares', value: delivery.shares })
  if (delivery.views !== null) numbers.push({ label: 'views', value: delivery.views })
  return numbers.length ? numbers : null
}

export default function DashboardPage() {
  const [posts, setPosts] = useState<Post[]>([])
  const [connectedCount, setConnectedCount] = useState(0)
  const [engagement, setEngagement] = useState<EngagementSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [view, setView] = useState<'wall' | 'list'>('wall')
  const [focusedId, setFocusedId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [postResponse, accountResponse, engagementResponse] = await Promise.all([
        fetch('/api/posts', { cache: 'no-store' }),
        fetch('/api/oauth/accounts', { cache: 'no-store' }),
        fetch('/api/engagement', { cache: 'no-store' }),
      ])
      if (!postResponse.ok) throw new Error('The posts could not be loaded.')
      if (!accountResponse.ok) throw new Error('The connections could not be loaded.')

      const postData = await postResponse.json()
      const accountData = await accountResponse.json()
      // The API answers with the state as it is stored ("PUBLISHED"), the page
      // shows it in its own words ("published").
      setPosts(
        ((postData.posts || []) as { status: string }[]).map((post) => ({
          ...post,
          status: toStatus(post.status),
          rawStatus: post.status,
        })) as Post[],
      )
      setConnectedCount(new Set((accountData.accounts || []).map((account: { provider: string }) => account.provider)).size)
      if (engagementResponse.ok) {
        const engagementData = await engagementResponse.json()
        setEngagement((engagementData.engagement || null) as EngagementSummary | null)
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load the dashboard.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  /** Asks every platform for the numbers of what it published. */
  const refreshEngagement = useCallback(async () => {
    setRefreshing(true)
    setError('')
    try {
      const response = await fetch('/api/engagement', { method: 'POST' })
      if (!response.ok) throw new Error('The numbers could not be read.')
      const data = await response.json()
      setEngagement((data.engagement || null) as EngagementSummary | null)
      await load()
    } catch (refreshError) {
      setError(refreshError instanceof Error ? refreshError.message : 'The numbers could not be read.')
    } finally {
      setRefreshing(false)
    }
  }, [load])

  const rows = useMemo<PlatformRow[]>(() => {
    const byPlatform = new Map<string, Post[]>()
    for (const post of posts) {
      const platform = post.deliveries[0]?.platform
      if (!platform) continue
      if (!byPlatform.has(platform)) byPlatform.set(platform, [])
      byPlatform.get(platform)!.push(post)
    }
    return Array.from(byPlatform.entries()).map(([id, platformPosts]) => ({
      id,
      name: nameOf(id),
      accent: accentOf(id),
      posts: platformPosts,
    }))
  }, [posts])

  const statStrip = useMemo(() => {
    const published = posts.filter((post) => post.status === 'published').length
    const scheduled = posts.filter((post) => post.status === 'scheduled').length
    const failed = posts.filter((post) => post.status === 'failed').length
    const drafts = posts.filter((post) => post.status === 'draft').length
    const deliveries = posts.reduce((total, post) => total + post.deliveries.length, 0)
    const publishedDeliveries = posts
      .filter((post) => post.status === 'published')
      .reduce((total, post) => total + post.deliveries.length, 0)
    return [
      { label: 'Published', value: String(published) },
      { label: 'Scheduled', value: String(scheduled) },
      { label: 'Failed', value: String(failed) },
      { label: 'Drafts', value: String(drafts) },
      { label: 'Deliveries', value: String(deliveries) },
      { label: 'Live posts', value: String(publishedDeliveries) },
      { label: 'Connected', value: String(connectedCount) },
    ]
  }, [posts, connectedCount])

  const focused = posts.find((post) => post.id === focusedId) ?? null

  const hasEngagement = engagement !== null && engagement.tracked > 0

  return (
    <>
      {/* Main wall */}
        <div className="w-full min-w-0">
          {/* Title row */}
          <div className="flex items-center justify-between px-4 md:px-6 pt-5 pb-4">
            <div>
              <h1 className="text-[22px] font-bold tracking-tight">Content Wall</h1>
              <p className="text-[13px] text-white/40 mt-0.5">Every post of this workspace, as posters in a catalog.</p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex bg-white/5 border border-white/10 rounded-lg p-0.5">
                <button onClick={() => setView('wall')} className={`px-3 py-1.5 text-[12px] font-medium rounded-md ${view === 'wall' ? 'bg-white/10 text-white' : 'text-white/40'}`}>Wall</button>
                <button onClick={() => setView('list')} className={`px-3 py-1.5 text-[12px] font-medium rounded-md ${view === 'list' ? 'bg-white/10 text-white' : 'text-white/40'}`}>List</button>
              </div>
              <button onClick={() => window.location.assign('/calendar?compose=1')} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#00d4aa] text-white text-[12.5px] font-semibold hover:bg-[#00b894] transition-colors">
                <Plus className="w-3.5 h-3.5" /> New Post
              </button>
            </div>
          </div>

          {/* Stat strip */}
          <div className="flex items-center gap-6 px-4 md:px-6 pb-4 overflow-x-auto scrollbar-hide">
            {statStrip.map((entry) => (
              <div key={entry.label} className="flex items-baseline gap-2 whitespace-nowrap">
                <span className="text-[11px] text-white/40 uppercase tracking-wide font-mono">{entry.label}</span>
                <span className="text-[16px] font-bold">{entry.value}</span>
              </div>
            ))}
          </div>

          {error && (
            <div className="mx-4 md:mx-6 mb-4 rounded-xl border border-red-400/20 bg-red-400/5 p-4 text-[13px] text-red-200 flex items-center justify-between gap-4">
              <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" />{error}</span>
              <button onClick={() => void load()} className="shrink-0 rounded-lg border border-white/15 px-3 py-1.5 text-[12px] hover:bg-white/10">Try again</button>
            </div>
          )}

          {/* Live engagement */}
          <AnimatePresence>
            {(hasEngagement || engagement?.tracked === 0) && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="mx-4 md:mx-6 mb-4 rounded-xl border border-white/10 bg-white/[0.025] p-4"
              >
                <div className="flex items-center justify-between gap-3 mb-3">
                  <div>
                    <h2 className="text-[14px] font-semibold">Live engagement</h2>
                    <p className="text-[11px] text-white/35 mt-0.5">
                      {engagement?.refreshedAt
                        ? `Read from the platforms on ${new Date(engagement.refreshedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`
                        : 'Not read from the platforms yet'}
                    </p>
                  </div>
                  <button
                    onClick={() => void refreshEngagement()}
                    disabled={refreshing}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 text-[12px] font-medium hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <RefreshCw className={clsx('w-3.5 h-3.5', refreshing && 'animate-spin')} />
                    {refreshing ? 'Reading…' : 'Read again'}
                  </button>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <EngagementTile icon={Heart} label="Likes" value={engagement?.likes ?? 0} />
                  <EngagementTile icon={MessageCircle} label="Comments" value={engagement?.comments ?? 0} />
                  <EngagementTile icon={Share2} label="Shares" value={engagement?.shares ?? 0} />
                  <EngagementTile icon={Eye} label="Views" value={engagement?.views ?? 0} />
                </div>

                {engagement && engagement.byPlatform.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-white/10 space-y-1.5">
                    {engagement.byPlatform.map((entry) => (
                      <div key={entry.platform} className="flex items-center gap-3 text-[12px]">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ background: accentOf(entry.platform) }} />
                        <span className="w-28 shrink-0 text-white/60">{nameOf(entry.platform)}</span>
                        <span className="flex-1 h-1 rounded-full bg-white/5 overflow-hidden">
                          <span
                            className="block h-full rounded-full"
                            style={{
                              background: accentOf(entry.platform),
                              width: `${shareOf(entry, engagement)}%`,
                            }}
                          />
                        </span>
                        <span className="font-mono text-white/70 tabular-nums">
                          {formatCount(entry.likes + entry.comments + entry.shares + entry.views)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {engagement && engagement.untracked > 0 && (
                  <p className="mt-3 text-[11px] text-white/35">
                    {engagement.untracked} published post{engagement.untracked === 1 ? '' : 's'} cannot report numbers — the platform does not tell a bot how many people read a message.
                  </p>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {loading ? (
            <div className="px-4 md:px-6 pb-16">
              <div className="h-40 animate-pulse rounded-xl border border-white/10 bg-white/5" />
            </div>
          ) : posts.length === 0 ? (
            <div className="px-4 md:px-6 pb-16">
              <div className="rounded-xl border border-dashed border-white/15 py-16 text-center">
                <p className="text-white/50 text-[13px]">Nothing published yet.</p>
                <p className="mt-1 text-[12px] text-white/30">
                  Write a post in the <a href="/studio" className="text-[#5ee7c6] hover:underline">Studio</a> or schedule one from the{' '}
                  <a href="/calendar" className="text-[#5ee7c6] hover:underline">Calendar</a>.
                </p>
              </div>
            </div>
          ) : view === 'wall' ? (
            /* Rows */
            <div className="space-y-6 pb-16">
              {rows.map((row) => (
                <div key={row.id}>
                  <div className="px-4 md:px-6 pb-2 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full" style={{ background: row.accent }} />
                    <h2 className="text-[14px] font-semibold">{row.name}</h2>
                    <span className="text-[11px] text-white/30 font-mono">{row.posts.length} posts</span>
                    <a href="/calendar" className="ml-auto text-[12px] text-white/50 hover:text-white flex items-center gap-1">Open calendar <ArrowRight className="w-3 h-3" /></a>
                  </div>
                  <WallRow posts={row.posts} onOpen={setFocusedId} />
                </div>
              ))}
            </div>
          ) : (
            <div className="px-4 md:px-6 pb-16 space-y-2">
              {posts.map((post) => {
                const platform = post.deliveries[0]?.platform ?? ''
                return (
                  <button
                    key={post.id}
                    onClick={() => setFocusedId(post.id)}
                    className="w-full text-left flex items-center gap-4 rounded-xl border border-white/10 bg-white/[0.025] p-4 hover:border-white/20 transition-colors"
                  >
                    <span className="w-10 h-10 rounded-xl shrink-0" style={{ background: accentOf(platform) }} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium">{post.content || 'Media post'}</span>
                      <span className="block text-[11px] text-white/40">
                        {nameOf(platform)} · {post.deliveries.length} deliver{post.deliveries.length === 1 ? 'y' : 'ies'} · {whenLabel(post)}
                      </span>
                    </span>
                    <span className="hidden sm:flex items-center gap-3 text-[11px] font-mono text-white/50">
                      <EngagementMini delivery={post.deliveries[0]} />
                    </span>
                    <StatusChip status={post.status} />
                  </button>
                )
              })}
            </div>
          )}
        </div>

      {/* Focused tile detail */}
      <AnimatePresence>
        {focused && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm"
            onClick={() => setFocusedId(null)}
          >
            <div className="absolute left-0 top-0 bottom-0 w-full max-w-2xl bg-[#101014] border-r border-white/10 p-6 overflow-y-auto" onClick={(e) => e.stopPropagation()}>
              <button onClick={() => setFocusedId(null)} className="flex items-center gap-2 text-[13px] text-white/50 hover:text-white mb-4">
                <ArrowLeft className="w-4 h-4" /> Back to wall
              </button>
              <div className="mb-4">
                <div className="aspect-[2/3] rounded-xl overflow-hidden relative">
                  <TileArtwork accent={accentOf(focused.deliveries[0]?.platform ?? '')} />
                </div>
                <div className="flex items-center gap-2 mb-2 mt-4">
                  <StatusChip status={focused.status} />
                  <span className="text-[12px] text-white/40">
                    {focused.deliveries.map((delivery) => nameOf(delivery.platform)).join(', ') || 'No account'}
                  </span>
                </div>
                <h2 className="text-[20px] font-bold tracking-tight whitespace-pre-wrap">{focused.content || 'Media post'}</h2>
                <p className="text-[13px] text-white/50 mt-2">{whenLabel(focused)}</p>

                <div className="mt-5 space-y-2">
                  {focused.deliveries.map((delivery) => {
                    const numbers = deliveryNumbers(delivery)
                    return (
                      <div key={delivery.id} className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-[12px] text-white/60">
                            {nameOf(delivery.platform)} · {delivery.accountHandle || delivery.accountName || 'connected account'}
                          </span>
                          {delivery.externalUrl ? (
                            <a href={delivery.externalUrl} target="_blank" rel="noreferrer" className="text-[12px] text-[#5ee7c6] hover:underline">Open post</a>
                          ) : delivery.error ? (
                            <span className="text-[11px] text-red-300 max-w-[50%] text-right">{delivery.error}</span>
                          ) : (
                            <span className="text-[11px] text-white/30">{delivery.status.toLowerCase()}</span>
                          )}
                        </div>
                        {numbers && (
                          <div className="mt-1.5 flex items-center gap-3 text-[11px] font-mono text-white/50">
                            {numbers.map((number) => (
                              <span key={number.label}>{number.label} {formatCount(number.value)}</span>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>

                <div className="flex gap-2 mt-6">
                  <button onClick={() => void refreshEngagement()} className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-white/8 border border-white/10 text-white text-[13px] font-semibold hover:bg-white/15">
                    <RefreshCw className={clsx('w-3.5 h-3.5', refreshing && 'animate-spin')} /> Read live numbers
                  </button>
                  <button onClick={() => window.location.assign('/calendar?compose=1')} className="flex-1 px-4 py-2.5 rounded-lg bg-[#00d4aa] text-white text-[13px] font-semibold">New post</button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

/** How much of the total the platform holds, for the bar of the platform. */
function shareOf(entry: EngagementPlatform, total: EngagementSummary): number {
  const sum = entry.likes + entry.comments + entry.shares + entry.views
  const all = total.likes + total.comments + total.shares + total.views
  if (!all) return 0
  return Math.round((sum / all) * 100)
}

function EngagementTile({ icon: Icon, label, value }: { icon: typeof Heart; label: string; value: number }) {
  return (
    <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5">
      <div className="flex items-center gap-1.5 mb-1">
        <Icon className="w-3.5 h-3.5 text-white/35" />
        <span className="text-[10px] text-white/40 uppercase tracking-wide font-mono">{label}</span>
      </div>
      <p className="text-[18px] font-bold tabular-nums">{formatCount(value)}</p>
    </div>
  )
}

/** The counters of a delivery, in one line. */
function EngagementMini({ delivery }: { delivery: Delivery | undefined }) {
  if (!delivery) return null
  const numbers = deliveryNumbers(delivery)
  if (!numbers) return <span className="text-white/25">—</span>
  return (
    <>
      {numbers.map((number) => (
        <span key={number.label}>{formatCount(number.value)}</span>
      ))}
    </>
  )
}

function WallRow({ posts, onOpen }: { posts: Post[]; onOpen: (id: string) => void }) {
  const [hoveredId, setHoveredId] = useState<string | null>(null)

  return (
    <div className="relative group">
      <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-2 px-4 md:px-6 scroll-smooth snap-x">
        {posts.map((post) => {
          const isFocused = hoveredId === post.id
          const accent = accentOf(post.deliveries[0]?.platform ?? '')
          return (
            <div
              key={post.id}
              className="snap-start shrink-0 w-[140px] md:w-[160px]"
              onClick={() => onOpen(post.id)}
              onMouseEnter={() => setHoveredId(post.id)}
              onMouseLeave={() => setHoveredId(null)}
            >
              <div className={clsx('relative rounded-lg overflow-hidden border transition-all duration-300 cursor-pointer', isFocused ? 'border-[#00d4aa] scale-[1.03] shadow-[0_0_30px_rgba(0,212,170,0.2)]' : 'border-white/10 hover:border-white/20')}>
                <div className="aspect-[2/3] w-full">
                  <TileArtwork accent={accent} />
                </div>
                <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/90 via-black/40 to-transparent">
                  <div className="text-[11px] font-medium leading-tight line-clamp-2">{post.content || 'Media post'}</div>
                </div>
                {isFocused && (
                  <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="absolute inset-0 p-2 flex flex-col">
                    <StatusChip status={post.status} />
                    <div className="mt-auto text-[10px] text-white/50 font-mono">{whenLabel(post)}</div>
                  </motion.div>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
