'use client'

import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { TrendingUp, TrendingDown, Activity, Users, Share2, Clock, RefreshCw } from 'lucide-react'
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

const PLATFORMS = [
  // Tier 1: Major Platforms
  { id: 'x', name: 'X / Twitter', handle: '@boloposter', accent: '#1d9bf0', icon: '✕' },
  { id: 'instagram', name: 'Instagram', handle: '@boloposter', accent: '#dd2a7b', icon: '📷' },
  { id: 'linkedin', name: 'LinkedIn', handle: 'in/boloposter', accent: '#0a66c2', icon: 'in' },
  { id: 'threads', name: 'Threads', handle: '@boloposter', accent: '#000000', icon: '@' },
  // Tier 2: Video & Short-form
  { id: 'tiktok', name: 'TikTok', handle: '@boloposter', accent: '#00f2ea', icon: '♪' },
  { id: 'youtube', name: 'YouTube', handle: '@boloposter', accent: '#ff0000', icon: '▶' },
  { id: 'facebook', name: 'Facebook', handle: 'fb/boloposter', accent: '#1877f2', icon: 'f' },
  { id: 'snapchat', name: 'Snapchat', handle: '@boloposter', accent: '#fffc00', icon: '👻' },
  // Tier 3: Professional & Creative
  { id: 'pinterest', name: 'Pinterest', handle: '@boloposter', accent: '#e60023', icon: 'P' },
  { id: 'reddit', name: 'Reddit', handle: 'u/boloposter', accent: '#ff4500', icon: '👽' },
  { id: 'medium', name: 'Medium', handle: '@boloposter', accent: '#000000', icon: 'M' },
  { id: 'substack', name: 'Substack', handle: '@boloposter', accent: '#ff6719', icon: '📧' },
  // Tier 4: Developer & Tech
  { id: 'github', name: 'GitHub', handle: 'boloposter', accent: '#181717', icon: '⌘' },
  { id: 'devto', name: 'DEV.to', handle: '@boloposter', accent: '#0a0a0a', icon: '🌐' },
  { id: 'hashnode', name: 'Hashnode', handle: '@boloposter', accent: '#2962ff', icon: '📝' },
  // Tier 5: Audio & Live Streaming
  { id: 'spotify', name: 'Spotify Podcasts', handle: '@boloposter', accent: '#1db954', icon: '🎵' },
  { id: 'twitch', name: 'Twitch', handle: 'boloposter', accent: '#9146ff', icon: '🎮' },
  { id: 'youtube-live', name: 'YouTube Live', handle: '@boloposter', accent: '#ff0000', icon: '🔴' },
  // Tier 6: Regional Platforms
  { id: 'weibo', name: 'Weibo', handle: '@boloposter', accent: '#e6162d', icon: '🐦' },
  { id: 'bilibili', name: 'Bilibili', handle: '@boloposter', accent: '#00a1d6', icon: '📺' },
  { id: 'xiaohongshu', name: 'Xiaohongshu', handle: '@boloposter', accent: '#e60023', icon: '📕' },
  // Tier 7: Emerging/Decentralized
  { id: 'mastodon', name: 'Mastodon', handle: '@boloposter', accent: '#6364ff', icon: '🐘' },
  { id: 'bluesky', name: 'Bluesky', handle: '@boloposter', accent: '#0085ff', icon: '🦋' },
  { id: 'nostr', name: 'Nostr', handle: '@boloposter', accent: '#7c3aed', icon: '🟣' },
  { id: 'lens', name: 'Lens Protocol', handle: '@boloposter', accent: '#00ff88', icon: '🌿' },
  { id: 'farcaster', name: 'Farcaster', handle: '@boloposter', accent: '#0052ff', icon: '🔮' },
];

const OVERVIEW_STATS = [
  { label: 'Total Impressions', value: '2.4M', delta: '+18.2%', trend: 'up', icon: Activity },
  { label: 'Engagement Rate', value: '12.4%', delta: '+2.1%', trend: 'up', icon: Share2 },
  { label: 'Follower Growth', value: '+8.7K', delta: '+3.4%', trend: 'up', icon: Users },
  { label: 'Posts Published', value: '124', delta: '+12', trend: 'up', icon: Clock },
  { label: 'Click-through Rate', value: '3.2%', delta: '-0.3%', trend: 'down', icon: TrendingUp },
  { label: 'Avg. Response Time', value: '4.2h', delta: '-1.1h', trend: 'up', icon: RefreshCw },
];

const TIME_RANGES = ['7d', '30d', '90d', '1y'] as const;
type TimeRange = typeof TIME_RANGES[number];

const generateTimeSeriesData = (range: TimeRange, platform?: string) => {
  const days = range === '7d' ? 7 : range === '30d' ? 30 : range === '90d' ? 90 : 365;
  const data = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(now);
    date.setDate(date.getDate() - i);
    const base = platform ? 1000 : 5000;
    const variance = Math.sin(i / 3) * base * 0.3 + Math.random() * base * 0.2;
    data.push({
      date: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      impressions: Math.floor(base + variance),
      engagement: Math.floor((base + variance) * (0.08 + Math.random() * 0.08)),
      clicks: Math.floor((base + variance) * (0.02 + Math.random() * 0.02)),
    });
  }
  return data;
};

const platformDistribution = [
  { platform: 'X / Twitter', value: 22, color: '#1d9bf0' },
  { platform: 'Instagram', value: 18, color: '#dd2a7b' },
  { platform: 'LinkedIn', value: 12, color: '#0a66c2' },
  { platform: 'TikTok', value: 10, color: '#00f2ea' },
  { platform: 'YouTube', value: 8, color: '#ff0000' },
  { platform: 'Facebook', value: 6, color: '#1877f2' },
  { platform: 'Threads', value: 5, color: '#000000' },
  { platform: 'Reddit', value: 4, color: '#ff4500' },
  { platform: 'Pinterest', value: 3, color: '#e60023' },
  { platform: 'Medium', value: 2, color: '#000000' },
  { platform: 'Substack', value: 2, color: '#ff6719' },
  { platform: 'GitHub', value: 2, color: '#181717' },
  { platform: 'Twitch', value: 2, color: '#9146ff' },
  { platform: 'Spotify', value: 1, color: '#1db954' },
  { platform: 'Others', value: 3, color: '#6b7280' },
];

const topPosts = [
  { id: '1', title: 'Product launch: "Bolt" AI engine', platform: 'X', impressions: 245000, engagement: 18200, rate: '7.4%', date: '2025-01-10', accent: '#1d9bf0' },
  { id: '2', title: 'Behind the scenes reel', platform: 'Instagram', impressions: 189000, engagement: 22100, rate: '11.7%', date: '2025-01-08', accent: '#dd2a7b' },
  { id: '3', title: 'Q3 metrics deep-dive', platform: 'LinkedIn', impressions: 98000, engagement: 8900, rate: '9.1%', date: '2025-01-05', accent: '#0a66c2' },
  { id: '4', title: 'Studio tour video', platform: 'TikTok', impressions: 456000, engagement: 34200, rate: '7.5%', date: '2025-01-12', accent: '#00f2ea' },
  { id: '5', title: 'AI content engine explainer', platform: 'YouTube', impressions: 156000, engagement: 12800, rate: '8.2%', date: '2025-01-03', accent: '#ff0000' },
];

export default function AnalyticsPage() {
  const [timeRange, setTimeRange] = useState<TimeRange>('30d');
  const [selectedPlatform, setSelectedPlatform] = useState<string>('all');
  const [view, setView] = useState<'overview' | 'platforms' | 'posts'>('overview');

  const timeSeriesData = useMemo(() => generateTimeSeriesData(timeRange, selectedPlatform === 'all' ? undefined : selectedPlatform), [timeRange, selectedPlatform]);

  const totals = useMemo(() => {
    return timeSeriesData.reduce((acc, d) => {
      acc.impressions += d.impressions;
      acc.engagement += d.engagement;
      acc.clicks += d.clicks;
      return acc;
    }, { impressions: 0, engagement: 0, clicks: 0 });
  }, [timeSeriesData]);

  const formatNumber = (n: number) => {
    if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
    if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
    return n.toString();
  };

  return (
    <>
      {/* Main content */}
        <div className="w-full min-w-0">
          <div className="p-4 md:p-6 space-y-6">
            {/* Title row */}
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-[22px] font-bold tracking-tight">Analytics</h1>
                <p className="text-[13px] text-white/40 mt-0.5">Track performance across all platforms and optimize your content strategy.</p>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex bg-white/5 border border-white/10 rounded-lg overflow-hidden">
                  {TIME_RANGES.map(r => (
                    <button key={r} onClick={() => setTimeRange(r)} className={`px-3 py-1.5 text-[12px] font-medium ${timeRange === r ? 'bg-white/10 text-white' : 'text-white/40'}`}>{r}</button>
                  ))}
                </div>
                <select value={selectedPlatform} onChange={e => setSelectedPlatform(e.target.value)} className="px-3 py-1.5 bg-white/5 border border-white/10 rounded-lg text-[12px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa] focus:border-transparent">
                  <option value="all">All Platforms</option>
                  {PLATFORMS.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
            </div>

            {/* Overview stats */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
              {OVERVIEW_STATS.map((stat, i) => (
                <motion.div key={stat.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="bg-white/5 border border-white/10 rounded-xl p-4">
                  <div className="flex items-center justify-between mb-2">
                    <stat.icon className="w-5 h-5 text-white/40" />
                    <span className={`text-[11px] font-medium ${stat.trend === 'up' ? 'text-emerald-400' : 'text-red-400'}`}>
                      {stat.trend === 'up' ? <TrendingUp className="w-3 h-3 inline" /> : <TrendingDown className="w-3 h-3 inline" />}
                      {stat.delta}
                    </span>
                  </div>
                  <p className="text-[11px] text-white/40 uppercase tracking-wide font-mono">{stat.label}</p>
                  <p className="text-[24px] font-bold mt-1">{stat.value}</p>
                </motion.div>
              ))}
            </div>

            {/* Time series chart */}
            <div className="bg-white/5 border border-white/10 rounded-xl p-4">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-[14px] font-semibold">Performance Over Time</h3>
                <div className="flex items-center gap-4 text-[12px] text-white/50">
                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded" style={{ background: '#00d4aa' }} /> Impressions</span>
                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded" style={{ background: '#00f2ea' }} /> Engagement</span>
                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded" style={{ background: '#22c55e' }} /> Clicks</span>
                </div>
              </div>
              <div className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={timeSeriesData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" vertical={false} />
                    <XAxis dataKey="date" stroke="#ffffff30" fontSize={11} tickLine={false} axisLine={false} tick={{ fill: '#ffffff40' }} interval={timeRange === '7d' ? 0 : timeRange === '30d' ? 3 : 7} />
                    <YAxis stroke="#ffffff30" fontSize={11} tickLine={false} axisLine={false} tick={{ fill: '#ffffff40' }} tickFormatter={formatNumber} />
                    <Tooltip
                      contentStyle={{ background: '#101014', border: '1px solid #ffffff10', borderRadius: '8px' }}
                      labelStyle={{ color: '#ffffff' }}
                      itemStyle={{ padding: '4px 0' }}
                      // @ts-ignore - Recharts formatter type is overly strict
                      formatter={(value: number) => [formatNumber(value), '']}
                    />
                    <Legend wrapperStyle={{ paddingTop: '8px' }} />
                    <Area type="monotone" dataKey="impressions" stroke="#00d4aa" fill="#00d4aa" fillOpacity={0.1} strokeWidth={2} name="Impressions" />
                    <Area type="monotone" dataKey="engagement" stroke="#00f2ea" fill="#00f2ea" fillOpacity={0.1} strokeWidth={2} name="Engagement" />
                    <Line type="monotone" dataKey="clicks" stroke="#22c55e" strokeWidth={2} strokeDasharray="5 5" dot={false} name="Clicks" />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-3 gap-4 mt-4 pt-4 border-t border-white/10">
                <div>
                  <p className="text-[11px] text-white/40 uppercase tracking-wide font-mono">Total Impressions</p>
                  <p className="text-[20px] font-bold mt-1">{formatNumber(totals.impressions)}</p>
                </div>
                <div>
                  <p className="text-[11px] text-white/40 uppercase tracking-wide font-mono">Total Engagement</p>
                  <p className="text-[20px] font-bold mt-1">{formatNumber(totals.engagement)}</p>
                </div>
                <div>
                  <p className="text-[11px] text-white/40 uppercase tracking-wide font-mono">Total Clicks</p>
                  <p className="text-[20px] font-bold mt-1">{formatNumber(totals.clicks)}</p>
                </div>
              </div>
            </div>

            {/* Platform distribution + Top posts */}
            <div className="grid lg:grid-cols-[1fr_1fr] gap-6">
              {/* Platform distribution */}
              <div className="bg-white/5 border border-white/10 rounded-xl p-4">
                <h3 className="text-[14px] font-semibold mb-4">Engagement by Platform</h3>
                <div className="h-[280px] flex items-center justify-center">
                  <ResponsiveContainer width={280} height={280}>
                    <PieChart>
                      <Pie
                        data={platformDistribution}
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
                        {platformDistribution.map((entry, i) => (
                          <Cell key={`cell-${i}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{ background: '#101014', border: '1px solid #ffffff10', borderRadius: '8px' }}
                        // @ts-ignore - Recharts formatter type is overly strict
                        formatter={(value: number) => [`${value}%`, 'Share']}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex flex-wrap justify-center gap-4 mt-4">
                  {platformDistribution.map(p => (
                    <div key={p.platform} className="flex items-center gap-2 text-[12px]">
                      <span className="w-3 h-3 rounded" style={{ background: p.color }} />
                      <span>{p.platform}</span>
                      <span className="text-white/40">{p.value}%</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Top posts */}
              <div className="bg-white/5 border border-white/10 rounded-xl overflow-hidden">
                <h3 className="text-[14px] font-semibold p-4 border-b border-white/10">Top Performing Posts</h3>
                <div className="divide-y divide-white/10">
                  {topPosts.map((post, i) => (
                    <motion.div key={post.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="p-4 hover:bg-white/3 transition-colors">
                      <div className="flex items-center gap-3 mb-2">
                        <span className="w-8 h-8 rounded-xl flex items-center justify-center text-[12px] font-bold" style={{ background: post.accent }}>
                          {PLATFORMS.find(p => p.id === post.platform.toLowerCase().replace(/ \/ .*/, ''))?.icon || '✕'}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium truncate">{post.title}</p>
                          <p className="text-[11px] text-white/40 flex items-center gap-2 mt-0.5">
                            <span>{post.platform}</span>
                            <span>·</span>
                            <span>{formatDate(post.date)}</span>
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[11px] text-white/40">Impressions</p>
                          <p className="font-semibold">{formatNumber(post.impressions)}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4 text-[12px]">
                        <span className="flex items-center gap-1 text-emerald-400 font-medium">
                          <Share2 className="w-3.5 h-3.5" /> {post.engagement.toLocaleString()}
                        </span>
                        <span className="flex items-center gap-1 text-[#00f2ea] font-medium">
                          <Activity className="w-3.5 h-3.5" /> {post.rate}
                        </span>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
    </>
  );
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}