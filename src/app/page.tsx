'use client'

import { useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Plus, ArrowLeft, ArrowRight, Layers } from 'lucide-react'
import clsx from 'clsx'

export type PostStatus = 'published' | 'scheduled' | 'draft' | 'failed'

interface Post {
  id: string
  title: string
  platform: string
  handle: string
  status: PostStatus
  scheduledAt: string
  likes: string
  comments: string
  shares: string
  art: string
  artFrom: string
  artVia: string
  artTo: string
}

interface PlatformRow { id: string; name: string; handle: string; accent: string; posts: Post[] }

const ROWS: PlatformRow[] = [
  { id: 'x', name: 'X / Twitter', handle: '@boloposter', accent: '#1d9bf0', posts: [
    { id: 'x1', title: 'Product launch: “Bolt” — our new AI content engine, live now', platform: 'X', handle: '@boloposter', status: 'published', scheduledAt: '2h ago', likes: '4.2K', comments: '311', shares: '402', art: 'radial', artFrom: '#0a1a2b', artVia: '#1d9bf0', artTo: '#05080f' },
    { id: 'x2', title: 'Behind the scenes: how we scripted the launch reel', platform: 'X', handle: '@boloposter', status: 'scheduled', scheduledAt: 'Tomorrow · 9:12 AM', likes: '—', comments: '—', shares: '—', art: 'linear', artFrom: '#061018', artVia: '#00f2ea', artTo: '#030a0e' },
    { id: 'x3', title: 'We grew 3× faster than planned. Here is the exact math.', platform: 'X', handle: '@boloposter', status: 'failed', scheduledAt: 'Yesterday · 6:00 PM', likes: '1.1K', comments: '208', shares: '96', art: 'radial', artFrom: '#101418', artVia: '#00d4aa', artTo: '#050507' },
  ]},
  { id: 'instagram', name: 'Instagram', handle: '@boloposter', accent: '#dd2a7b', posts: [
    { id: 'ig1', title: 'New drop — “Bolt” campaign visuals, shot day', platform: 'Instagram', handle: '@boloposter', status: 'scheduled', scheduledAt: 'Tomorrow · 8:30 AM', likes: '—', comments: '—', shares: '—', art: 'linear', artFrom: '#2b0a14', artVia: '#f58529', artTo: '#12050a' },
    { id: 'ig2', title: 'POV: your AI writes the caption and you ship the reel', platform: 'Instagram', handle: '@boloposter', status: 'published', scheduledAt: '3 days ago', likes: '12.8K', comments: '940', shares: '210', art: 'radial', artFrom: '#140a1c', artVia: '#8134af', artTo: '#0a0610' },
  ]},
  { id: 'linkedin', name: 'LinkedIn', handle: 'in/boloposter', accent: '#0a66c2', posts: [
    { id: 'li1', title: 'How a solo operator automated their content engine (with receipts)', platform: 'LinkedIn', handle: 'in/boloposter', status: 'published', scheduledAt: 'Yesterday · 12:00 PM', likes: '2.4K', comments: '312', shares: '780', art: 'linear', artFrom: '#06101c', artVia: '#0a66c2', artTo: '#04070d' },
    { id: 'li2', title: 'Q3 content engine metrics: output ↑ 3.1×, quality ↑ 0.8×', platform: 'LinkedIn', handle: 'in/boloposter', status: 'draft', scheduledAt: 'Unscheduled draft', likes: '—', comments: '—', shares: '—', art: 'radial', artFrom: '#0c1018', artVia: '#22c55e', artTo: '#06090d' },
  ]},
  { id: 'tiktok', name: 'TikTok', handle: '@boloposter', accent: '#00f2ea', posts: [
    { id: 'tt1', title: 'Studio tour: we built the content studio in a weekend', platform: 'TikTok', handle: '@boloposter', status: 'scheduled', scheduledAt: 'Tomorrow · 6:00 PM', likes: '—', comments: '—', shares: '—', art: 'radial', artFrom: '#021416', artVia: '#00f2ea', artTo: '#010909' },
  ]},
  { id: 'youtube', name: 'YouTube', handle: '@boloposter', accent: '#ff0000', posts: [
    { id: 'yt1', title: 'The AI content engine, explained in 9 minutes', platform: 'YouTube', handle: '@boloposter', status: 'published', scheduledAt: '5 days ago', likes: '8.7K', comments: '1.2K', shares: '430', art: 'linear', artFrom: '#160404', artVia: '#ff0000', artTo: '#080303' },
  ]},
];

const STATUS_META: Record<PostStatus, { label: string; color: string; bg: string }> = {
  published: { label: 'Published', color: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/30' },
  scheduled: { label: 'Scheduled', color: 'text-amber-400', bg: 'bg-amber-500/10 border-amber-500/30' },
  draft: { label: 'Draft', color: 'text-gray-400', bg: 'bg-gray-500/10 border-gray-500/30' },
  failed: { label: 'Failed', color: 'text-red-400', bg: 'bg-red-500/10 border-red-500/30' },
};

const STAT_STRIP = [
  { label: 'Published', value: '24', delta: '+12%' },
  { label: 'Scheduled', value: '7', delta: '+3' },
  { label: 'Engagement', value: '12.4%', delta: '+2.1%' },
  { label: 'Connected', value: '6', delta: '' },
];

function TileArtwork({ post }: { post: Post }) {
  const bg = post.art === 'radial'
    ? `radial-gradient(circle at 30% 25%, ${post.artVia}, transparent 55%), radial-gradient(circle at 75% 80%, ${post.artTo}, transparent 50%), linear-gradient(160deg, ${post.artFrom}, #050507)`
    : `linear-gradient(${post.artFrom} 0%, ${post.artVia} 55%, ${post.artTo} 100%)`;
  return <div className="tile-artwork absolute inset-0" style={{ backgroundImage: bg }} />;
}

function StatusChip({ status }: { status: PostStatus }) {
  const meta = STATUS_META[status];
  return <span className={clsx('px-2 py-0.5 rounded-full border text-[10px] font-medium uppercase tracking-wide', meta.bg, meta.color)}>{meta.label}</span>;
}

export default function DashboardPage() {
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [view, setView] = useState<'wall' | 'list'>('wall');

  const allPosts = useMemo(() => ROWS.flatMap((r) => r.posts.map((p) => ({ ...p, row: r }))), []);

  return (
    <>
      {/* Main wall */}
        <div className="w-full min-w-0">
          {/* Title row */}
          <div className="flex items-center justify-between px-4 md:px-6 pt-5 pb-4">
            <div>
              <h1 className="text-[22px] font-bold tracking-tight">Content Wall</h1>
              <p className="text-[13px] text-white/40 mt-0.5">Every post across every platform, as posters in a catalog.</p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex bg-white/5 border border-white/10 rounded-lg p-0.5">
                <button onClick={() => setView('wall')} className={`px-3 py-1.5 text-[12px] font-medium rounded-md ${view === 'wall' ? 'bg-white/10 text-white' : 'text-white/40'}`}>Wall</button>
                <button onClick={() => setView('list')} className={`px-3 py-1.5 text-[12px] font-medium rounded-md ${view === 'list' ? 'bg-white/10 text-white' : 'text-white/40'}`}>List</button>
              </div>
              <button className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#00d4aa] text-white text-[12.5px] font-semibold hover:bg-[#00b894] transition-colors">
                <Plus className="w-3.5 h-3.5" /> New Post
              </button>
            </div>
          </div>

          {/* Stat strip */}
          <div className="flex items-center gap-6 px-4 md:px-6 pb-4 overflow-x-auto scrollbar-hide">
            {STAT_STRIP.map((s) => (
              <div key={s.label} className="flex items-baseline gap-2 whitespace-nowrap">
                <span className="text-[11px] text-white/40 uppercase tracking-wide font-mono">{s.label}</span>
                <span className="text-[16px] font-bold">{s.value}</span>
                {s.delta && <span className="text-[11px] text-emerald-400 font-medium">{s.delta}</span>}
              </div>
            ))}
          </div>

          {/* Rows */}
          <div className="space-y-6 pb-16">
            <div>
              <div className="px-4 md:px-6 pb-2 flex items-center gap-2">
                <Layers className="w-3.5 h-3.5 text-white/40" />
                <span className="text-[11px] text-white/40 uppercase tracking-wider font-mono">Cross-platform mix</span>
              </div>
              <WallRow posts={allPosts.filter((p) => p.status === 'draft' || p.status === 'failed')} />
            </div>
            {ROWS.map((row) => (
              <div key={row.id}>
                <div className="px-4 md:px-6 pb-2 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full" style={{ background: row.accent }} />
                  <h2 className="text-[14px] font-semibold">{row.name}</h2>
                  <span className="text-[11px] text-white/30 font-mono">{row.posts.length} posts</span>
                  <a href={`/${row.id}`} className="ml-auto text-[12px] text-white/50 hover:text-white flex items-center gap-1">View all <ArrowRight className="w-3 h-3" /></a>
                </div>
                <WallRow posts={row.posts} />
              </div>
            ))}
          </div>
        </div>

      {/* Focused tile detail — streaming wall pattern */}
      <AnimatePresence>
        {focusedId && (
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
              {ROWS.flatMap((r) => r.posts.map((p) => p.id === focusedId ? (
                <div key={p.id}>
                  <div className="aspect-[2/3] rounded-xl overflow-hidden relative mb-4">
                    <TileArtwork post={p} />
                  </div>
                  <div className="flex items-center gap-2 mb-2">
                    <StatusChip status={p.status} />
                    <span className="text-[12px] text-white/40">{p.platform} · {p.handle}</span>
                  </div>
                  <h2 className="text-[20px] font-bold tracking-tight">{p.title}</h2>
                  <p className="text-[13px] text-white/50 mt-2">{p.scheduledAt}</p>
                  <div className="flex gap-4 mt-5 text-[12px] text-white/50">
                    <span>♥ {p.likes}</span><span>💬 {p.comments}</span><span>↗ {p.shares}</span>
                  </div>
                  <div className="flex gap-2 mt-6">
                    <button onClick={() => window.location.assign('/calendar?compose=1')} className="flex-1 px-4 py-2.5 rounded-lg bg-[#00d4aa] text-white text-[13px] font-semibold">Publish Now</button>
                    <button onClick={() => window.location.assign('/calendar?compose=1')} className="flex-1 px-4 py-2.5 rounded-lg bg-white/8 border border-white/10 text-white text-[13px] font-semibold">Reschedule</button>
                  </div>
                </div>
              ) : null))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function WallRow({ posts }: { posts: Post[] }) {
  const [focusedId, setFocusedId] = useState<string | null>(null);

  return (
    <div className="relative group">
      <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-2 px-4 md:px-6 scroll-smooth snap-x">
        {posts.map((post) => {
          const isFocused = focusedId === post.id;
          return (
            <div key={post.id} className="snap-start shrink-0 w-[140px] md:w-[160px]" onClick={() => setFocusedId(isFocused ? null : post.id)}>
              <div className={clsx('relative rounded-lg overflow-hidden border transition-all duration-300 cursor-pointer', isFocused ? 'border-[#00d4aa] scale-[1.03] shadow-[0_0_30px_rgba(229,9,20,0.25)]' : 'border-white/10 hover:border-white/20')}>
                <div className="aspect-[2/3] w-full">
                  <TileArtwork post={post} />
                </div>
                <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/90 via-black/40 to-transparent">
                  <div className="text-[11px] font-medium leading-tight line-clamp-2">{post.title}</div>
                </div>
                {isFocused && (
                  <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="absolute inset-0 p-2 flex flex-col">
                    <StatusChip status={post.status} />
                    <div className="mt-auto text-[10px] text-white/50 font-mono">{post.scheduledAt}</div>
                  </motion.div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
