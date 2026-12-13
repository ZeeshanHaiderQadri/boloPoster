'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Plus, ChevronLeft, ChevronRight, MoreVertical, Clock, Trash2, Edit, Calendar as CalIcon, Loader2, Send, AlertCircle } from 'lucide-react'
import clsx from 'clsx'
import { toast } from 'sonner'
import { PLATFORM_CATALOG } from '@/lib/platform-catalog'

interface Delivery {
  id: string
  platform: string
  status: string
  externalId: string | null
  externalUrl: string | null
  error: string | null
  accountId: string
  accountName: string | null
  accountHandle: string | null
}

interface Post {
  id: string
  content: string
  mediaUrls: string[]
  status: string
  publishedAt: string | null
  error: string | null
  createdAt: string
  updatedAt: string
  scheduledAt: string | null
  deliveries: Delivery[]
}

interface ConnectedAccount {
  id: string
  provider: string
  accountName: string | null
  accountHandle: string | null
}

const STATUS_COLORS: Record<string, string> = {
  DRAFT: 'text-gray-400 bg-gray-500/10 border-gray-500/20',
  SCHEDULED: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
  PUBLISHING: 'text-sky-400 bg-sky-500/10 border-sky-500/20',
  PUBLISHED: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  PARTIAL: 'text-orange-400 bg-orange-500/10 border-orange-500/20',
  FAILED: 'text-red-400 bg-red-500/10 border-red-500/20',
}

const STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draft',
  SCHEDULED: 'Scheduled',
  PUBLISHING: 'Publishing',
  PUBLISHED: 'Published',
  PARTIAL: 'Partly published',
  FAILED: 'Failed',
}

const PLATFORM_META = new Map(PLATFORM_CATALOG.map((platform) => [platform.id, platform]))

function platformMeta(platform: string) {
  return PLATFORM_META.get(platform) ?? { name: platform, accent: '#6b7280', mark: '•' }
}

function toDateKey(date: Date): string {
  const year = date.getFullYear()
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatDate(dateStr: string): string {
  const date = new Date(`${dateStr}T00:00:00`)
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function getWeekRange(date: Date): string {
  const start = new Date(date)
  start.setDate(date.getDate() - date.getDay())
  const end = new Date(start)
  end.setDate(start.getDate() + 6)
  return `${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`
}

async function readError(response: Response) {
  try {
    const data = await response.json()
    return data.error || 'The request could not be completed.'
  } catch {
    return 'The local server returned an unexpected response.'
  }
}

export default function CalendarPage() {
  const [currentMonth, setCurrentMonth] = useState(() => new Date())
  const [view, setView] = useState<'month' | 'week' | 'list'>('month')
  const [selectedDate, setSelectedDate] = useState<Date | null>(null)
  const [showNewPost, setShowNewPost] = useState(false)

  const [posts, setPosts] = useState<Post[]>([])
  const [accounts, setAccounts] = useState<ConnectedAccount[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [content, setContent] = useState('')
  const [mediaUrl, setMediaUrl] = useState('')
  const [selectedAccounts, setSelectedAccounts] = useState<string[]>([])
  const [scheduleDate, setScheduleDate] = useState(() => toDateKey(new Date()))
  const [scheduleTime, setScheduleTime] = useState('09:00')
  const [submitting, setSubmitting] = useState<'publish' | 'schedule' | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [postResponse, accountResponse] = await Promise.all([
        fetch('/api/posts', { cache: 'no-store' }),
        fetch('/api/oauth/accounts', { cache: 'no-store' }),
      ])
      if (!postResponse.ok) throw new Error(await readError(postResponse))
      if (!accountResponse.ok) throw new Error(await readError(accountResponse))

      const postData = await postResponse.json()
      const accountData = await accountResponse.json()
      setPosts(postData.posts || [])
      setAccounts(accountData.accounts || [])
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load the calendar.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('compose') === '1') {
      setShowNewPost(true)
      window.history.replaceState({}, '', '/calendar')
    }
  }, [])

  const daysInMonth = useMemo(() => {
    const year = currentMonth.getFullYear()
    const month = currentMonth.getMonth()
    const firstDay = new Date(year, month, 1).getDay()
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const prevMonthDays = new Date(year, month, 0).getDate()
    return { firstDay, daysInMonth, prevMonthDays, year, month }
  }, [currentMonth])

  const monthName = currentMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })

  const postDate = useCallback((post: Post) => {
    const stamp = post.scheduledAt || post.publishedAt || post.createdAt
    return toDateKey(new Date(stamp))
  }, [])

  const postsByDate = useMemo(() => {
    const map: Record<string, Post[]> = {}
    posts.forEach((post) => {
      const key = postDate(post)
      if (!map[key]) map[key] = []
      map[key].push(post)
    })
    return map
  }, [posts, postDate])

  const selectedDatePosts = selectedDate ? postsByDate[toDateKey(selectedDate)] || [] : []

  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const goPrevMonth = () => setCurrentMonth(d => new Date(d.getFullYear(), d.getMonth() - 1, 1))
  const goNextMonth = () => setCurrentMonth(d => new Date(d.getFullYear(), d.getMonth() + 1, 1))
  const goToday = () => { setCurrentMonth(new Date()); setSelectedDate(null); }

  function toggleAccount(id: string) {
    setSelectedAccounts(current =>
      current.includes(id) ? current.filter(accountId => accountId !== id) : [...current, id],
    )
  }

  async function createPost(publishNow: boolean) {
    if (!content.trim()) {
      toast.error('Write something to post.')
      return
    }
    if (selectedAccounts.length === 0) {
      toast.error('Choose at least one connected account.')
      return
    }

    let scheduledAt: string | undefined
    if (!publishNow) {
      const date = new Date(`${scheduleDate}T${scheduleTime || '09:00'}`)
      if (Number.isNaN(date.getTime())) {
        toast.error('That schedule time is not valid.')
        return
      }
      scheduledAt = date.toISOString()
    }

    setSubmitting(publishNow ? 'publish' : 'schedule')
    try {
      const response = await fetch('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content,
          mediaUrls: mediaUrl.trim() ? [mediaUrl.trim()] : [],
          accountIds: selectedAccounts,
          scheduledAt: scheduledAt ?? null,
        }),
      })
      if (!response.ok) throw new Error(await readError(response))
      const created = await response.json()

      if (publishNow) {
        const publishResponse = await fetch(`/api/posts/${created.post.id}/publish`, { method: 'POST' })
        if (!publishResponse.ok) throw new Error(await readError(publishResponse))
        const outcome = await publishResponse.json()
        if (outcome.failed > 0) {
          toast.error(`Published to ${outcome.published} of ${outcome.published + outcome.failed} accounts.`)
        } else {
          toast.success(`Published to ${outcome.published} account${outcome.published === 1 ? '' : 's'}.`)
        }
      } else {
        toast.success('Post scheduled.')
      }

      setContent('')
      setMediaUrl('')
      setSelectedAccounts([])
      setShowNewPost(false)
      await load()
    } catch (submitError) {
      toast.error(submitError instanceof Error ? submitError.message : 'The post could not be created.')
    } finally {
      setSubmitting(null)
    }
  }

  const renderPost = (post: Post) => {
    const meta = post.deliveries[0] ? platformMeta(post.deliveries[0].platform) : null
    return (
      <div key={post.id} className="p-2 bg-white/5 border border-white/10 rounded-lg text-[11px]">
        <div className="flex items-center gap-1.5 mb-1">
          {meta && (
            <span style={{ background: meta.accent }} className="w-5 h-5 rounded flex items-center justify-center text-[9px] font-bold">
              {meta.mark}
            </span>
          )}
          <span className="font-medium truncate">{post.content || 'Media post'}</span>
        </div>
        <div className="flex items-center gap-1 text-[10px] text-white/40">
          <Clock className="w-3 h-3" />
          {post.scheduledAt
            ? new Date(post.scheduledAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
            : new Date(post.publishedAt || post.createdAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
        </div>
      </div>
    )
  }

  return (
    <>
      {/* Main content */}
        <div className="w-full min-w-0">
          <div className="p-4 md:p-6 space-y-6">
            {/* Title row */}
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-[22px] font-bold tracking-tight">Content Calendar</h1>
                <p className="text-[13px] text-white/40 mt-0.5">Schedule and visualize your content pipeline across all platforms.</p>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex bg-white/5 border border-white/10 rounded-lg p-0.5">
                  {(['month', 'week', 'list'] as const).map(v => (
                    <button key={v} onClick={() => setView(v)} className={`px-3 py-1.5 text-[12px] font-medium rounded-md ${view === v ? 'bg-white/10 text-white' : 'text-white/40 hover:text-white'}`}>{v.charAt(0).toUpperCase() + v.slice(1)}</button>
                  ))}
                </div>
                <button onClick={() => setShowNewPost(true)} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#00d4aa] text-white text-[12.5px] font-semibold hover:bg-[#00b894] transition-colors">
                  <Plus className="w-3.5 h-3.5" /> New Post
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-red-400/20 bg-red-400/5 p-4 text-[13px] text-red-200 flex items-center justify-between gap-4">
                <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" />{error}</span>
                <button onClick={() => void load()} className="shrink-0 rounded-lg border border-white/15 px-3 py-1.5 text-[12px] hover:bg-white/10">Try again</button>
              </div>
            )}

            {/* Month view */}
            {view === 'month' && (
              <div className="bg-white/5 border border-white/10 rounded-xl overflow-hidden">
                {/* Month header */}
                <div className="flex items-center justify-between p-4 border-b border-white/10">
                  <button onClick={goPrevMonth} className="p-2 rounded-lg hover:bg-white/10 transition-colors"><ChevronLeft className="w-5 h-5" /></button>
                  <button onClick={goToday} className="px-3 py-1.5 text-[12px] font-medium rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-colors">Today</button>
                  <h2 className="text-[18px] font-semibold">{monthName}</h2>
                  <button onClick={goNextMonth} className="p-2 rounded-lg hover:bg-white/10 transition-colors"><ChevronRight className="w-5 h-5" /></button>
                </div>

                {/* Weekday headers */}
                <div className="grid grid-cols-7 border-b border-white/10">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
                    <div key={d} className="p-3 text-center text-[11px] text-white/40 uppercase tracking-wide font-mono border-r border-white/5 last:border-0">{d}</div>
                  ))}
                </div>

                {/* Calendar grid */}
                <div className="grid grid-cols-7">
                  {/* Previous month trailing days */}
                  {Array.from({ length: daysInMonth.firstDay }).map((_, i) => (
                    <div key={`prev-${i}`} className="aspect-square p-2 border-r border-white/5 border-b border-white/5 bg-white/3">
                      <span className="text-[12px] text-white/20">{daysInMonth.prevMonthDays - daysInMonth.firstDay + i + 1}</span>
                    </div>
                  ))}

                  {/* Current month days */}
                  {Array.from({ length: daysInMonth.daysInMonth }).map((_, i) => {
                    const day = i + 1;
                    const date = new Date(daysInMonth.year, daysInMonth.month, day);
                    const dateStr = toDateKey(date);
                    const dayPosts = postsByDate[dateStr] || [];
                    const isToday = date.getTime() === today.getTime();
                    const isSelected = selectedDate ? toDateKey(selectedDate) === dateStr : false;

                    return (
                      <motion.div
                        key={dateStr}
                        onClick={() => setSelectedDate(date)}
                        className={clsx(
                          'relative aspect-square p-2 border-r border-white/5 border-b border-white/5 cursor-pointer transition-colors',
                          isToday && 'bg-[#00d4aa]/10',
                          isSelected && 'bg-white/10 ring-1 ring-[#00d4aa]',
                          'hover:bg-white/5'
                        )}
                      >
                        <div className={clsx('text-[13px] font-medium', isToday && 'text-[#00d4aa]')}>{day}</div>
                        <div className="mt-1 space-y-1 max-h-[calc(100%-28px)] overflow-hidden">
                          {dayPosts.slice(0, 3).map(post => (
                            <div key={post.id} className="h-2 rounded" style={{ background: platformMeta(post.deliveries[0]?.platform ?? '').accent }} title={post.content} />
                          ))}
                          {dayPosts.length > 3 && (
                            <div className="text-[10px] text-white/30 text-center">+{dayPosts.length - 3} more</div>
                          )}
                        </div>
                      </motion.div>
                    );
                  })}

                  {/* Next month leading days */}
                  {Array.from({ length: 42 - daysInMonth.firstDay - daysInMonth.daysInMonth }).map((_, i) => (
                    <div key={`next-${i}`} className="aspect-square p-2 border-r border-white/5 border-b border-white/5 bg-white/3">
                      <span className="text-[12px] text-white/20">{i + 1}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Week view */}
            {view === 'week' && (
              <div className="bg-white/5 border border-white/10 rounded-xl overflow-hidden">
                <div className="flex items-center justify-between p-4 border-b border-white/10">
                  <button onClick={() => setCurrentMonth(d => new Date(d.getTime() - 7 * 86400000))} className="p-2 rounded-lg hover:bg-white/10"><ChevronLeft className="w-5 h-5" /></button>
                  <h2 className="text-[18px] font-semibold">{getWeekRange(currentMonth)}</h2>
                  <button onClick={() => setCurrentMonth(d => new Date(d.getTime() + 7 * 86400000))} className="p-2 rounded-lg hover:bg-white/10"><ChevronRight className="w-5 h-5" /></button>
                </div>
                <div className="grid grid-cols-7">
                  {Array.from({ length: 7 }).map((_, i) => {
                    const day = new Date(currentMonth);
                    day.setDate(day.getDate() - currentMonth.getDay() + i);
                    const dateStr = toDateKey(day);
                    const dayPosts = postsByDate[dateStr] || [];
                    const isToday = day.getTime() === today.getTime();
                    return (
                      <div key={dateStr} className="border-r border-white/5 last:border-0 p-4 min-h-[300px]">
                        <div className={clsx('flex items-center justify-between mb-3', isToday && 'text-[#00d4aa]')}>
                          <span className="text-[12px] text-white/40 uppercase tracking-wide font-mono">{day.toLocaleDateString('en-US', { weekday: 'short' })}</span>
                          <span className="text-[16px] font-bold">{day.getDate()}</span>
                        </div>
                        <div className="space-y-2">
                          {dayPosts.map(renderPost)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* List view */}
            {view === 'list' && (
              <div className="bg-white/5 border border-white/10 rounded-xl overflow-hidden">
                <div className="p-4 border-b border-white/10 flex items-center justify-between">
                  <h2 className="text-[16px] font-semibold">Your posts</h2>
                  <span className="text-[12px] text-white/40">{posts.length} total</span>
                </div>
                {loading ? (
                  <div className="p-10 text-center text-white/40 text-[13px]">Loading posts…</div>
                ) : posts.length === 0 ? (
                  <div className="p-10 text-center">
                    <p className="text-white/40 text-[13px]">No posts yet.</p>
                    <button onClick={() => setShowNewPost(true)} className="mt-3 text-[12px] text-[#5ee7c6] hover:underline">Write the first one</button>
                  </div>
                ) : (
                  <div className="divide-y divide-white/10">
                    {posts.map(post => (
                      <motion.div key={post.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="p-4 hover:bg-white/3 transition-colors flex items-center gap-4">
                        <div className="w-12 h-12 rounded-xl flex items-center justify-center text-[14px] font-bold" style={{ background: platformMeta(post.deliveries[0]?.platform ?? '').accent }}>
                          {platformMeta(post.deliveries[0]?.platform ?? '').mark}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium truncate">{post.content || 'Media post'}</span>
                            <span className={`px-2 py-0.5 rounded-full border text-[10px] font-medium uppercase tracking-wide ${STATUS_COLORS[post.status] ?? STATUS_COLORS.DRAFT}`}>{STATUS_LABELS[post.status] ?? post.status}</span>
                          </div>
                          <div className="flex items-center gap-3 mt-1 text-[12px] text-white/50 flex-wrap">
                            <span className="flex items-center gap-1"><CalIcon className="w-3 h-3" /> {formatDate(postDate(post))}</span>
                            {post.scheduledAt && (
                              <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {new Date(post.scheduledAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</span>
                            )}
                            <span className="flex items-center gap-1.5">
                              {post.deliveries.map(delivery => {
                                const meta = platformMeta(delivery.platform)
                                return (
                                  <span
                                    key={delivery.id}
                                    title={`${meta.name}${delivery.accountHandle ? ` · ${delivery.accountHandle}` : ''}${delivery.error ? ` · ${delivery.error}` : ''}`}
                                    className="w-5 h-5 rounded flex items-center justify-center text-[9px] font-bold"
                                    style={{ background: delivery.status === 'FAILED' ? '#ef4444' : meta.accent }}
                                  >
                                    {meta.mark}
                                  </span>
                                )
                              })}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <button className="p-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors" title="Edit"><Edit className="w-4 h-4 text-white/60" /></button>
                          <button className="p-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors" title="Delete"><Trash2 className="w-4 h-4 text-white/60" /></button>
                          <button className="p-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors" title="More"><MoreVertical className="w-4 h-4 text-white/60" /></button>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Selected date detail */}
            {selectedDate && selectedDatePosts.length > 0 && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="bg-white/5 border border-white/10 rounded-xl p-4">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-[14px] font-semibold">Posts on {formatDate(toDateKey(selectedDate))}</h3>
                  <button onClick={() => setSelectedDate(null)} className="text-[12px] text-white/50 hover:text-white">Clear selection</button>
                </div>
                <div className="space-y-2">
                  {selectedDatePosts.map(post => (
                    <div key={post.id} className="p-3 bg-white/3 border border-white/10 rounded-lg flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl flex items-center justify-center text-[12px] font-bold" style={{ background: platformMeta(post.deliveries[0]?.platform ?? '').accent }}>
                          {platformMeta(post.deliveries[0]?.platform ?? '').mark}
                        </div>
                        <div className="min-w-0">
                          <span className="font-medium block truncate">{post.content || 'Media post'}</span>
                          <span className={`inline-block mt-1 px-2 py-0.5 rounded-full border text-[10px] font-medium uppercase tracking-wide ${STATUS_COLORS[post.status] ?? STATUS_COLORS.DRAFT}`}>{STATUS_LABELS[post.status] ?? post.status}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-[12px] text-white/50 shrink-0">
                        {post.deliveries.map(delivery => {
                          const meta = platformMeta(delivery.platform)
                          return (
                            <span
                              key={delivery.id}
                              title={`${meta.name}${delivery.error ? ` · ${delivery.error}` : ''}`}
                              className="w-6 h-6 rounded flex items-center justify-center text-[10px] font-bold"
                              style={{ background: delivery.status === 'FAILED' ? '#ef4444' : meta.accent }}
                            >
                              {meta.mark}
                            </span>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </div>
        </div>

      {/* New Post Modal */}
      {showNewPost && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowNewPost(false)}>
          <motion.div initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} className="bg-[#101014] border border-white/10 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <h3 className="text-[16px] font-semibold">New Post</h3>
              <button onClick={() => setShowNewPost(false)} className="p-2 rounded-lg hover:bg-white/10 transition-colors"><MoreVertical className="w-5 h-5 rotate-90" /></button>
            </div>
            <div className="p-4 space-y-4">
              <textarea
                value={content}
                onChange={event => setContent(event.target.value)}
                placeholder="What do you want to post?"
                className="w-full h-24 p-3 bg-white/5 border border-white/10 rounded-lg text-[13px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa] focus:border-transparent resize-none"
              />
              <div>
                <label className="text-[11px] text-white/40 uppercase tracking-wide font-mono block mb-1">Media URL (optional)</label>
                <input
                  type="url"
                  value={mediaUrl}
                  onChange={event => setMediaUrl(event.target.value)}
                  placeholder="https://… for platforms that fetch media"
                  className="w-full p-3 bg-white/5 border border-white/10 rounded-lg text-[13px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa]"
                />
              </div>
              <div>
                <p className="text-[11px] text-white/40 uppercase tracking-wide font-mono mb-2">Connected accounts</p>
                {accounts.length === 0 ? (
                  <p className="text-[12px] text-white/45">
                    No accounts connected yet. <a href="/connections" className="text-[#5ee7c6] hover:underline">Connect one</a> to publish.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {accounts.map(account => {
                      const meta = platformMeta(account.provider)
                      const checked = selectedAccounts.includes(account.id)
                      return (
                        <label key={account.id} className={clsx('flex items-center gap-2 px-3 py-2 border rounded-lg cursor-pointer text-[12px]', checked ? 'bg-white/5 border-white/20' : 'bg-transparent border-white/10 hover:border-white/20')}>
                          <input type="checkbox" checked={checked} onChange={() => toggleAccount(account.id)} className="w-4 h-4 accent-[#00d4aa]" />
                          <span className="w-6 h-6 rounded flex items-center justify-center text-[10px] font-bold" style={{ background: meta.accent }}>{meta.mark}</span>
                          <span>{meta.name}</span>
                          <span className="text-[10px] text-white/35">{account.accountHandle || account.accountName || ''}</span>
                        </label>
                      )
                    })}
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[11px] text-white/40 uppercase tracking-wide font-mono block mb-1">Date</label>
                  <input type="date" value={scheduleDate} onChange={event => setScheduleDate(event.target.value)} className="w-full p-3 bg-white/5 border border-white/10 rounded-lg text-[13px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa]" />
                </div>
                <div>
                  <label className="text-[11px] text-white/40 uppercase tracking-wide font-mono block mb-1">Time</label>
                  <input type="time" value={scheduleTime} onChange={event => setScheduleTime(event.target.value)} className="w-full p-3 bg-white/5 border border-white/10 rounded-lg text-[13px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa]" />
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <button onClick={() => setShowNewPost(false)} disabled={submitting !== null} className="flex-1 px-4 py-3 rounded-lg bg-white/5 border border-white/10 text-white font-semibold hover:bg-white/10 disabled:opacity-50">Cancel</button>
                <button onClick={() => void createPost(false)} disabled={submitting !== null || !content.trim() || selectedAccounts.length === 0} className="flex-1 px-4 py-3 rounded-lg bg-white/5 border border-white/10 text-white font-semibold hover:bg-white/10 disabled:opacity-40">
                  {submitting === 'schedule' ? <Loader2 className="w-4 h-4 mr-2 inline animate-spin" /> : <Clock className="w-4 h-4 mr-2 inline" />}
                  Schedule
                </button>
                <button onClick={() => void createPost(true)} disabled={submitting !== null || !content.trim() || selectedAccounts.length === 0} className="flex-1 px-4 py-3 rounded-lg bg-[#00d4aa] text-white font-semibold hover:bg-[#00b894] disabled:opacity-40">
                  {submitting === 'publish' ? <Loader2 className="w-4 h-4 mr-2 inline animate-spin" /> : <Send className="w-4 h-4 mr-2 inline" />}
                  Publish now
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </>
  );
}
