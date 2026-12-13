'use client'

import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Plus, ChevronLeft, ChevronRight, MoreVertical, Clock, Trash2, Edit, Calendar as CalIcon } from 'lucide-react'
import clsx from 'clsx'

const MOCK_POSTS = [
  { id: '1', title: 'Product launch: "Bolt" AI engine', platform: 'X', handle: '@boloposter', status: 'scheduled', date: '2025-01-15', time: '09:00', accent: '#1d9bf0', icon: '✕' },
  { id: '2', title: 'Behind the scenes reel', platform: 'Instagram', handle: '@boloposter', status: 'scheduled', date: '2025-01-15', time: '14:00', accent: '#dd2a7b', icon: '📷' },
  { id: '3', title: 'Q3 metrics deep-dive', platform: 'LinkedIn', handle: 'in/boloposter', status: 'published', date: '2025-01-14', time: '12:00', accent: '#0a66c2', icon: 'in' },
  { id: '4', title: 'Studio tour video', platform: 'TikTok', handle: '@boloposter', status: 'scheduled', date: '2025-01-16', time: '18:00', accent: '#00f2ea', icon: '♪' },
  { id: '5', title: 'AI content engine explainer', platform: 'YouTube', handle: '@boloposter', status: 'draft', date: '2025-01-17', time: '10:00', accent: '#ff0000', icon: '▶' },
  { id: '6', title: 'Community Q&A announcement', platform: 'X', handle: '@boloposter', status: 'scheduled', date: '2025-01-18', time: '11:00', accent: '#1d9bf0', icon: '✕' },
  { id: '7', title: 'Customer success story', platform: 'LinkedIn', handle: 'in/boloposter', status: 'scheduled', date: '2025-01-19', time: '13:00', accent: '#0a66c2', icon: 'in' },
  { id: '8', title: 'Weekly tips carousel', platform: 'Instagram', handle: '@boloposter', status: 'draft', date: '2025-01-20', time: '16:00', accent: '#dd2a7b', icon: '📷' },
];

const STATUS_COLORS = {
  scheduled: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
  published: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  draft: 'text-gray-400 bg-gray-500/10 border-gray-500/20',
  failed: 'text-red-400 bg-red-500/10 border-red-500/20',
};

const STATUS_LABELS = {
  scheduled: 'Scheduled',
  published: 'Published',
  draft: 'Draft',
  failed: 'Failed',
};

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

export default function CalendarPage() {
  const [currentMonth, setCurrentMonth] = useState(() => new Date());
  const [view, setView] = useState<'month' | 'week' | 'list'>('month');
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [showNewPost, setShowNewPost] = useState(false);

  const daysInMonth = useMemo(() => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthDays = new Date(year, month, 0).getDate();
    return { firstDay, daysInMonth, prevMonthDays, year, month };
  }, [currentMonth]);

  const monthName = currentMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  const postsByDate = useMemo(() => {
    const map: Record<string, typeof MOCK_POSTS> = {};
    MOCK_POSTS.forEach(p => {
      if (!map[p.date]) map[p.date] = [];
      map[p.date].push(p);
    });
    return map;
  }, []);

  const selectedDatePosts = selectedDate ? postsByDate[selectedDate.toISOString().split('T')[0]] || [] : [];

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const goPrevMonth = () => setCurrentMonth(d => new Date(d.getFullYear(), d.getMonth() - 1, 1));
  const goNextMonth = () => setCurrentMonth(d => new Date(d.getFullYear(), d.getMonth() + 1, 1));
  const goToday = () => { setCurrentMonth(new Date()); setSelectedDate(null); };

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
                    <button key={v} onClick={() => setView(v)} className={`px-3 py-1.5 text-[12px] font-medium rounded-md ${view === v ? 'bg-white/10 text-white' : 'text-white/40'}`}>{v.charAt(0).toUpperCase() + v.slice(1)}</button>
                  ))}
                </div>
                <button onClick={() => setShowNewPost(true)} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#00d4aa] text-white text-[12.5px] font-semibold hover:bg-[#00b894] transition-colors">
                  <Plus className="w-3.5 h-3.5" /> New Post
                </button>
              </div>
            </div>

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
                    const dateStr = date.toISOString().split('T')[0];
                    const posts = postsByDate[dateStr] || [];
                    const isToday = date.getTime() === today.getTime();
                    const isSelected = selectedDate?.toISOString().split('T')[0] === dateStr;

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
                          {posts.slice(0, 3).map(p => (
                            <div key={p.id} className="h-2 rounded" style={{ background: p.accent }} title={p.title} />
                          ))}
                          {posts.length > 3 && (
                            <div className="text-[10px] text-white/30 text-center">+{posts.length - 3} more</div>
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
                    const dateStr = day.toISOString().split('T')[0];
                    const posts = postsByDate[dateStr] || [];
                    const isToday = day.getTime() === today.getTime();
                    return (
                      <div key={dateStr} className="border-r border-white/5 last:border-0 p-4 min-h-[300px]">
                        <div className={clsx('flex items-center justify-between mb-3', isToday && 'text-[#00d4aa]')}>
                          <span className="text-[12px] text-white/40 uppercase tracking-wide font-mono">{day.toLocaleDateString('en-US', { weekday: 'short' })}</span>
                          <span className="text-[16px] font-bold">{day.getDate()}</span>
                        </div>
                        <div className="space-y-2">
                          {posts.map(p => (
                            <motion.div key={p.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} className="p-2 bg-white/5 border border-white/10 rounded-lg text-[11px]">
                              <div className="flex items-center gap-1.5 mb-1">
                                <span style={{ background: p.accent }} className="w-5 h-5 rounded flex items-center justify-center text-[9px] font-bold">{p.icon}</span>
                                <span className="font-medium truncate">{p.title}</span>
                              </div>
                              <div className="flex items-center gap-1 text-[10px] text-white/40">
                                <Clock className="w-3 h-3" /> {p.time}
                              </div>
                            </motion.div>
                          ))}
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
                  <h2 className="text-[16px] font-semibold">Upcoming Posts</h2>
                  <select className="bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-[12px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa]" defaultValue="all">
                    <option value="all">All Platforms</option>
                    <option value="x">X / Twitter</option>
                    <option value="instagram">Instagram</option>
                    <option value="linkedin">LinkedIn</option>
                    <option value="tiktok">TikTok</option>
                    <option value="youtube">YouTube</option>
                  </select>
                </div>
                <div className="divide-y divide-white/10">
                  {MOCK_POSTS.sort((a, b) => a.date.localeCompare(b.date)).map(post => (
                    <motion.div key={post.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="p-4 hover:bg-white/3 transition-colors flex items-center gap-4">
                      <div className="w-12 h-12 rounded-xl flex items-center justify-center text-[14px] font-bold" style={{ background: post.accent }}>{post.icon}</div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-medium truncate">{post.title}</span>
                          <span className={`px-2 py-0.5 rounded-full border text-[10px] font-medium uppercase tracking-wide ${STATUS_COLORS[post.status as keyof typeof STATUS_COLORS]}`}>{STATUS_LABELS[post.status as keyof typeof STATUS_LABELS]}</span>
                        </div>
                        <div className="flex items-center gap-3 mt-1 text-[12px] text-white/50">
                          <span className="flex items-center gap-1"><CalIcon className="w-3 h-3" /> {formatDate(post.date)}</span>
                          <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {post.time}</span>
                          <span className="flex items-center gap-1">{post.platform} · {post.handle}</span>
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
              </div>
            )}

            {/* Selected date detail */}
            {selectedDate && selectedDatePosts.length > 0 && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="bg-white/5 border border-white/10 rounded-xl p-4">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-[14px] font-semibold">Posts on {formatDate(selectedDate.toISOString().split('T')[0])}</h3>
                  <button onClick={() => setSelectedDate(null)} className="text-[12px] text-white/50 hover:text-white">Clear selection</button>
                </div>
                <div className="space-y-2">
                  {selectedDatePosts.map(post => (
                    <div key={post.id} className="p-3 bg-white/3 border border-white/10 rounded-lg flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl flex items-center justify-center text-[12px] font-bold" style={{ background: post.accent }}>{post.icon}</div>
                        <div>
                          <span className="font-medium">{post.title}</span>
                          <span className={`px-2 py-0.5 rounded-full border text-[10px] font-medium uppercase tracking-wide ml-2 ${STATUS_COLORS[post.status as keyof typeof STATUS_COLORS]}`}>{STATUS_LABELS[post.status as keyof typeof STATUS_LABELS]}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-[12px] text-white/50">
                        <span>{post.time}</span>
                        <span>{post.platform}</span>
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
              <h3 className="text-[16px] font-semibold">Schedule New Post</h3>
              <button onClick={() => setShowNewPost(false)} className="p-2 rounded-lg hover:bg-white/10 transition-colors"><MoreVertical className="w-5 h-5 rotate-90" /></button>
            </div>
            <div className="p-4 space-y-4">
              <textarea placeholder="What do you want to post?" className="w-full h-24 p-3 bg-white/5 border border-white/10 rounded-lg text-[13px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa] focus:border-transparent resize-none" />
              <div className="flex flex-wrap gap-2">
                {PLATFORMS.map(p => (
                  <label key={p.id} className="flex items-center gap-2 px-3 py-2 bg-white/5 border border-white/10 rounded-lg cursor-pointer text-[12px]">
                    <input type="checkbox" className="w-4 h-4 accent-[#00d4aa]" />
                    <span className="w-6 h-6 rounded flex items-center justify-center text-[10px] font-bold" style={{ background: p.accent }}>{p.icon}</span>
                    {p.name}
                  </label>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[11px] text-white/40 uppercase tracking-wide font-mono block mb-1">Date</label>
                  <input type="date" className="w-full p-3 bg-white/5 border border-white/10 rounded-lg text-[13px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa]" defaultValue={new Date().toISOString().split('T')[0]} />
                </div>
                <div>
                  <label className="text-[11px] text-white/40 uppercase tracking-wide font-mono block mb-1">Time</label>
                  <input type="time" className="w-full p-3 bg-white/5 border border-white/10 rounded-lg text-[13px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa]" defaultValue="09:00" />
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <button onClick={() => setShowNewPost(false)} className="flex-1 px-4 py-3 rounded-lg bg-white/5 border border-white/10 text-white font-semibold hover:bg-white/10">Cancel</button>
                <button className="flex-1 px-4 py-3 rounded-lg bg-[#00d4aa] text-white font-semibold hover:bg-[#00b894]">Schedule Post</button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </>
  );
}

function getWeekRange(date: Date): string {
  const start = new Date(date);
  start.setDate(date.getDate() - date.getDay());
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return `${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}