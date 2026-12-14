'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Activity, Users, Share2, Clock, RefreshCw, AlertCircle, Heart, MessageCircle, Eye } from 'lucide-react'
import clsx from 'clsx'
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ComposedChart,
} from 'recharts'
import { PLATFORM_CATALOG } from '@/lib/platform-catalog'

interface AnalyticsDay {
  date: string
  posts: number
  likes: number
  comments: number
  shares: number
  views: number
}

interface AnalyticsPlatform {
  platform: string
  posts: number
  likes: number
  comments: number
  shares: number
  views: number
}

interface AnalyticsPost {
  id: string
  content: string
  platform: string
  accountName: string | null
  externalUrl: string | null
  publishedAt: string | null
  likes: number
  comments: number
  shares: number
  views: number
  total: number
}

interface Analytics {
  range: string
  totals: {
    published: number
    scheduled: number
    failed: number
    drafts: number
    deliveries: number
    likes: number
    comments: number
    shares: number
    views: number
    trackedShare: number
  }
  days: AnalyticsDay[]
  platforms: AnalyticsPlatform[]
  topPosts: AnalyticsPost[]
}

const TIME_RANGES = ['7d', '30d', '90d', '1y'] as const
type TimeRange = (typeof TIME_RANGES)[number]

const PLATFORM_META = new Map(PLATFORM_CATALOG.map((platform) => [platform.id, platform]))

function accentOf(platform: string): string {
  return PLATFORM_META.get(platform)?.accent ?? '#6b7280'
}

function nameOf(platform: string): string {
  return PLATFORM_META.get(platform)?.name ?? platform
}

function formatNumber(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`
  return String(value)
}

export default function AnalyticsPage() {
  const [timeRange, setTimeRange] = useState<TimeRange>('30d')
  const [selectedPlatform, setSelectedPlatform] = useState<string>('all')
  const [data, setData] = useState<Analytics | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async (range: TimeRange) => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch(`/api/analytics?range=${range}`, { cache: 'no-store' })
      if (!response.ok) throw new Error('The numbers could not be loaded.')
      const payload = await response.json()
      setData((payload.analytics || null) as Analytics | null)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'The numbers could not be loaded.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load(timeRange) }, [load, timeRange])

  /** Asks the platforms for the numbers again. */
  const refresh = useCallback(async () => {
    setRefreshing(true)
    try {
      await fetch('/api/engagement', { method: 'POST' })
      await load(timeRange)
    } finally {
      setRefreshing(false)
    }
  }, [load, timeRange])

  const series = useMemo(() => {
    if (!data) return []
    if (selectedPlatform === 'all') return data.days
    const platform = data.platforms.find((entry) => entry.platform === selectedPlatform)
    if (!platform) return data.days
    // The daily split per platform is not kept, so the platform total is
    // spread over the days that carry its posts.
    const posts = data.days.reduce((total, day) => total + day.posts, 0)
    if (!posts) return data.days.map((day) => ({ ...day, likes: 0, comments: 0, shares: 0, views: 0 }))
    return data.days.map((day) => ({
      ...day,
      likes: Math.round((platform.likes * day.posts) / posts),
      comments: Math.round((platform.comments * day.posts) / posts),
      shares: Math.round((platform.shares * day.posts) / posts),
      views: Math.round((platform.views * day.posts) / posts),
    }))
  }, [data, selectedPlatform])

  const distribution = useMemo(() => {
    if (!data) return []
    return data.platforms
      .map((entry) => ({
        platform: nameOf(entry.platform),
        value: entry.likes + entry.comments + entry.shares + entry.views,
        color: accentOf(entry.platform),
        posts: entry.posts,
      }))
      .filter((entry) => entry.value > 0)
  }, [data])

  const overview = useMemo(() => {
    if (!data) return []
    const totals = data.totals
    const engagement = totals.likes + totals.comments + totals.shares
    const reach = totals.views + engagement
    return [
      { label: 'Published', value: String(totals.published), icon: Clock },
      { label: 'Scheduled', value: String(totals.scheduled), icon: Activity },
      { label: 'Likes', value: formatNumber(totals.likes), icon: Heart },
      { label: 'Comments', value: formatNumber(totals.comments), icon: MessageCircle },
      { label: 'Shares', value: formatNumber(totals.shares), icon: Share2 },
      { label: 'Views', value: formatNumber(totals.views), icon: Eye },
      { label: 'Reach', value: formatNumber(reach), icon: Activity },
      { label: 'Tracked', value: `${totals.trackedShare}%`, icon: Users },
    ]
  }, [data])

  return (
    <>
        <div className="w-full min-w-0">
          <div className="p-4 md:p-6 space-y-6">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h1 className="text-[22px] font-bold tracking-tight">Analytics</h1>
                <p className="text-[13px] text-white/40 mt-0.5">
                  The numbers of your own posts, read from the platforms they went out to.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex bg-white/5 border border-white/10 rounded-lg overflow-hidden">
                  {TIME_RANGES.map((range) => (
                    <button
                      key={range}
                      onClick={() => setTimeRange(range)}
                      className={clsx('px-3 py-1.5 text-[12px] font-medium', timeRange === range ? 'bg-white/10 text-white' : 'text-white/40')}
                    >
                      {range}
                    </button>
                  ))}
                </div>
                <select
                  value={selectedPlatform}
                  onChange={(event) => setSelectedPlatform(event.target.value)}
                  className="px-3 py-1.5 bg-white/5 border border-white/10 rounded-lg text-[12px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa]"
                >
                  <option value="all">All Platforms</option>
                  {(data?.platforms ?? []).map((entry) => (
                    <option key={entry.platform} value={entry.platform}>{nameOf(entry.platform)}</option>
                  ))}
                </select>
                <button
                  onClick={() => void refresh()}
                  disabled={refreshing}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 text-[12px] font-medium hover:bg-white/10 disabled:opacity-50"
                >
                  <RefreshCw className={clsx('w-3.5 h-3.5', refreshing && 'animate-spin')} />
                  {refreshing ? 'Reading…' : 'Read again'}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-red-400/20 bg-red-400/5 p-4 text-[13px] text-red-200 flex items-center justify-between gap-4">
                <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" />{error}</span>
                <button onClick={() => void load(timeRange)} className="shrink-0 rounded-lg border border-white/15 px-3 py-1.5 text-[12px] hover:bg-white/10">Try again</button>
              </div>
            )}

            {loading && !data ? (
              <div className="h-40 animate-pulse rounded-xl border border-white/10 bg-white/5" />
            ) : (
              <>
                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3">
                  {overview.map((stat, index) => (
                    <motion.div
                      key={stat.label}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.03 }}
                      className="bg-white/5 border border-white/10 rounded-xl p-3"
                    >
                      <stat.icon className="w-4 h-4 text-white/40 mb-1.5" />
                      <p className="text-[10px] text-white/40 uppercase tracking-wide font-mono">{stat.label}</p>
                      <p className="text-[20px] font-bold mt-0.5 tabular-nums">{stat.value}</p>
                    </motion.div>
                  ))}
                </div>

                <div className="bg-white/5 border border-white/10 rounded-xl p-4">
                  <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
                    <div>
                      <h3 className="text-[14px] font-semibold">Over time</h3>
                      <p className="text-[11px] text-white/35">The engagement of the posts of each day, as it stands now.</p>
                    </div>
                    <div className="flex items-center gap-4 text-[12px] text-white/50">
                      <span className="flex items-center gap-1"><span className="w-2 h-2 rounded" style={{ background: '#00d4aa' }} /> Likes</span>
                      <span className="flex items-center gap-1"><span className="w-2 h-2 rounded" style={{ background: '#00f2ea' }} /> Comments</span>
                      <span className="flex items-center gap-1"><span className="w-2 h-2 rounded" style={{ background: '#22c55e' }} /> Views</span>
                    </div>
                  </div>
                  <div className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={series}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" vertical={false} />
                        <XAxis
                          dataKey="date"
                          stroke="#ffffff30"
                          fontSize={11}
                          tickLine={false}
                          axisLine={false}
                          tick={{ fill: '#ffffff40' }}
                          tickFormatter={(value: string) => value.slice(5)}
                          interval={timeRange === '7d' ? 0 : timeRange === '30d' ? 4 : 14}
                        />
                        <YAxis stroke="#ffffff30" fontSize={11} tickLine={false} axisLine={false} tick={{ fill: '#ffffff40' }} tickFormatter={formatNumber} />
                        <Tooltip
                          contentStyle={{ background: '#101014', border: '1px solid #ffffff10', borderRadius: '8px' }}
                          labelStyle={{ color: '#ffffff' }}
                          // @ts-ignore - Recharts formatter type is overly strict
                          formatter={(value: number) => [formatNumber(value), '']}
                        />
                        <Legend wrapperStyle={{ paddingTop: '8px' }} />
                        <Area type="monotone" dataKey="likes" stroke="#00d4aa" fill="#00d4aa" fillOpacity={0.1} strokeWidth={2} name="Likes" />
                        <Area type="monotone" dataKey="comments" stroke="#00f2ea" fill="#00f2ea" fillOpacity={0.1} strokeWidth={2} name="Comments" />
                        <Line type="monotone" dataKey="views" stroke="#22c55e" strokeWidth={2} strokeDasharray="5 5" dot={false} name="Views" />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="grid lg:grid-cols-[1fr_1fr] gap-6">
                  <div className="bg-white/5 border border-white/10 rounded-xl p-4">
                    <h3 className="text-[14px] font-semibold mb-1">Engagement by platform</h3>
                    <p className="text-[11px] text-white/35 mb-4">Likes, comments, shares and views together.</p>
                    {distribution.length === 0 ? (
                      <div className="py-14 flex items-center justify-center text-[12px] text-white/30 text-center px-6">
                        No platform has reported numbers yet. Publish something and press "Read again".
                      </div>
                    ) : (
                      <>
                        <div className="h-[280px] flex items-center justify-center">
                          <ResponsiveContainer width={280} height={280}>
                            <PieChart>
                              <Pie
                                data={distribution}
                                cx="50%"
                                cy="50%"
                                innerRadius={60}
                                outerRadius={100}
                                paddingAngle={2}
                                dataKey="value"
                                nameKey="platform"
                                // @ts-ignore - Recharts PieLabel type is overly strict
                                label={({ name, percent }: { name: string; percent: number }) => `${name} ${(percent * 100).toFixed(0)}%`}
                                labelLine={false}
                              >
                                {distribution.map((entry, index) => (
                                  <Cell key={`cell-${index}`} fill={entry.color} />
                                ))}
                              </Pie>
                              <Tooltip
                                contentStyle={{ background: '#101014', border: '1px solid #ffffff10', borderRadius: '8px' }}
                                // @ts-ignore - Recharts formatter type is overly strict
                                formatter={(value: number) => [formatNumber(value), 'Engagement']}
                              />
                            </PieChart>
                          </ResponsiveContainer>
                        </div>
                        <div className="flex flex-wrap justify-center gap-4 mt-4">
                          {distribution.map((entry) => (
                            <div key={entry.platform} className="flex items-center gap-2 text-[12px]">
                              <span className="w-3 h-3 rounded" style={{ background: entry.color }} />
                              <span>{entry.platform}</span>
                              <span className="text-white/40">{formatNumber(entry.value)}</span>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>

                  <div className="bg-white/5 border border-white/10 rounded-xl overflow-hidden">
                    <h3 className="text-[14px] font-semibold p-4 border-b border-white/10">Top posts</h3>
                    {data && data.topPosts.length > 0 ? (
                      <div className="divide-y divide-white/10">
                        {data.topPosts.slice(0, 8).map((post, index) => (
                          <motion.div
                            key={post.id}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: index * 0.04 }}
                            className="p-4 hover:bg-white/3 transition-colors"
                          >
                            <div className="flex items-center gap-3 mb-2">
                              <span className="w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-bold shrink-0" style={{ background: accentOf(post.platform) }}>
                                {nameOf(post.platform).slice(0, 2).toUpperCase()}
                              </span>
                              <div className="flex-1 min-w-0">
                                <p className="font-medium truncate text-[13px]">{post.content || 'Media post'}</p>
                                <p className="text-[11px] text-white/40 flex items-center gap-2 mt-0.5">
                                  <span>{nameOf(post.platform)}</span>
                                  {post.publishedAt && (
                                    <>
                                      <span>·</span>
                                      <span>{new Date(post.publishedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                                    </>
                                  )}
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="text-[11px] text-white/40">Engagement</p>
                                <p className="font-semibold tabular-nums">{formatNumber(post.total)}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-4 text-[12px]">
                              <span className="flex items-center gap-1 text-emerald-400 font-medium"><Heart className="w-3.5 h-3.5" /> {formatNumber(post.likes)}</span>
                              <span className="flex items-center gap-1 text-[#00f2ea] font-medium"><MessageCircle className="w-3.5 h-3.5" /> {formatNumber(post.comments)}</span>
                              <span className="flex items-center gap-1 text-white/50 font-medium"><Share2 className="w-3.5 h-3.5" /> {formatNumber(post.shares)}</span>
                              <span className="flex items-center gap-1 text-white/35 font-medium"><Eye className="w-3.5 h-3.5" /> {formatNumber(post.views)}</span>
                              {post.externalUrl && (
                                <a href={post.externalUrl} target="_blank" rel="noreferrer" className="ml-auto text-[12px] text-[#5ee7c6] hover:underline">Open</a>
                              )}
                            </div>
                          </motion.div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-10 text-center text-[12px] text-white/30">
                        Nothing has been published yet, so there is nothing to rank.
                      </div>
                    )}
                  </div>
                </div>

                <div className="bg-white/5 border border-white/10 rounded-xl p-4">
                  <h3 className="text-[14px] font-semibold mb-4">Posts per platform</h3>
                  {data && data.platforms.length > 0 ? (
                    <div className="h-[220px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data.platforms.map((entry) => ({ ...entry, name: nameOf(entry.platform) }))}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" vertical={false} />
                          <XAxis dataKey="name" stroke="#ffffff30" fontSize={11} tickLine={false} axisLine={false} tick={{ fill: '#ffffff40' }} />
                          <YAxis stroke="#ffffff30" fontSize={11} tickLine={false} axisLine={false} tick={{ fill: '#ffffff40' }} />
                          <Tooltip
                            contentStyle={{ background: '#101014', border: '1px solid #ffffff10', borderRadius: '8px' }}
                            labelStyle={{ color: '#ffffff' }}
                          />
                          <Legend wrapperStyle={{ paddingTop: '8px' }} />
                          <Bar dataKey="posts" fill="#00d4aa" radius={[4, 4, 0, 0]} name="Posts" />
                          <Bar dataKey="likes" fill="#00f2ea" radius={[4, 4, 0, 0]} name="Likes" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div className="h-[120px] flex items-center justify-center text-[12px] text-white/30">
                      No posts yet.
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
    </>
  );
}
