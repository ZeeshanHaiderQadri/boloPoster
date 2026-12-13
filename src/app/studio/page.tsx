'use client'

import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Sparkles, Copy, Image, Video, RotateCw, Zap, SlidersHorizontal } from 'lucide-react'
import clsx from 'clsx'

const AI_MODELS = [
  { id: 'ollama-llama3', name: 'Ollama · llama3', provider: 'Local', type: 'text' },
  { id: 'ollama-mistral', name: 'Ollama · mistral', provider: 'Local', type: 'text' },
  { id: 'openai-gpt4o', name: 'GPT-4o', provider: 'OpenAI', type: 'text' },
  { id: 'openai-gpt4o-mini', name: 'GPT-4o mini', provider: 'OpenAI', type: 'text' },
  { id: 'anthropic-claude-3.5-sonnet', name: 'Claude 3.5 Sonnet', provider: 'Anthropic', type: 'text' },
  { id: 'google-gemini-1.5-pro', name: 'Gemini 1.5 Pro', provider: 'Google', type: 'text' },
  { id: 'openai-dalle3', name: 'DALL·E 3', provider: 'OpenAI', type: 'image' },
  { id: 'openai-gpt-image-1', name: 'GPT-Image-1', provider: 'OpenAI', type: 'image' },
];

const PLATFORMS = [
  // Tier 1: Major Platforms
  { id: 'x', name: 'X / Twitter', handle: '@boloposter', accent: '#1d9bf0', limits: '280 chars · 4 images · 2:20 video', icon: '✕' },
  { id: 'instagram', name: 'Instagram', handle: '@boloposter', accent: '#dd2a7b', limits: '2200 chars · 10 media · 90s reel', icon: '📷' },
  { id: 'linkedin', name: 'LinkedIn', handle: 'in/boloposter', accent: '#0a66c2', limits: '3000 chars · 9 images · 10min video', icon: 'in' },
  { id: 'threads', name: 'Threads', handle: '@boloposter', accent: '#000000', limits: '500 chars · 10 media · 5min video', icon: '@' },
  // Tier 2: Video & Short-form
  { id: 'tiktok', name: 'TikTok', handle: '@boloposter', accent: '#00f2ea', limits: '2200 chars · 10min video · 35 photos', icon: '♪' },
  { id: 'youtube', name: 'YouTube', handle: '@boloposter', accent: '#ff0000', limits: '5000 chars · 12hr video · 60s shorts', icon: '▶' },
  { id: 'facebook', name: 'Facebook', handle: 'fb/boloposter', accent: '#1877f2', limits: '63206 chars · 10 media · 4hr live', icon: 'f' },
  { id: 'snapchat', name: 'Snapchat', handle: '@boloposter', accent: '#fffc00', limits: '250 chars · 60s video · AR lenses', icon: '👻' },
  // Tier 3: Professional & Creative
  { id: 'pinterest', name: 'Pinterest', handle: '@boloposter', accent: '#e60023', limits: '500 chars · 10 images · 15min video', icon: 'P' },
  { id: 'reddit', name: 'Reddit', handle: 'u/boloposter', accent: '#ff4500', limits: '40000 chars · 20 images · 15min video', icon: '👽' },
  { id: 'medium', name: 'Medium', handle: '@boloposter', accent: '#000000', limits: 'Unlimited · 10 images · embeds', icon: 'M' },
  { id: 'substack', name: 'Substack', handle: '@boloposter', accent: '#ff6719', limits: 'Unlimited · audio · video · embeds', icon: '📧' },
  // Tier 4: Developer & Tech
  { id: 'github', name: 'GitHub', handle: 'boloposter', accent: '#181717', limits: 'Unlimited · markdown · 100MB files', icon: '⌘' },
  { id: 'devto', name: 'DEV.to', handle: '@boloposter', accent: '#0a0a0a', limits: 'Unlimited · markdown · canonical URLs', icon: '🌐' },
  { id: 'hashnode', name: 'Hashnode', handle: '@boloposter', accent: '#2962ff', limits: 'Unlimited · markdown · GraphQL API', icon: '📝' },
  // Tier 5: Audio & Live Streaming
  { id: 'spotify', name: 'Spotify Podcasts', handle: '@boloposter', accent: '#1db954', limits: 'Unlimited audio · 512MB/ep · video', icon: '🎵' },
  { id: 'twitch', name: 'Twitch', handle: 'boloposter', accent: '#9146ff', limits: 'Unlimited · 1080p60 · 4K partner', icon: '🎮' },
  { id: 'youtube-live', name: 'YouTube Live', handle: '@boloposter', accent: '#ff0000', limits: 'Unlimited · 4K · DVR · archive', icon: '🔴' },
  // Tier 6: Regional Platforms
  { id: 'weibo', name: 'Weibo', handle: '@boloposter', accent: '#e6162d', limits: '2000 chars · 9 images · 5min video', icon: '🐦' },
  { id: 'bilibili', name: 'Bilibili', handle: '@boloposter', accent: '#00a1d6', limits: 'Unlimited · 4K · 20GB single file', icon: '📺' },
  { id: 'xiaohongshu', name: 'Xiaohongshu', handle: '@boloposter', accent: '#e60023', limits: '1000 chars · 9 images · 5min video', icon: '📕' },
  // Tier 7: Emerging/Decentralized
  { id: 'mastodon', name: 'Mastodon', handle: '@boloposter', accent: '#6364ff', limits: '500 chars · 4 media · 40MB · ActivityPub', icon: '🐘' },
  { id: 'bluesky', name: 'Bluesky', handle: '@boloposter', accent: '#0085ff', limits: '300 chars · 4 images · 1min · AT Protocol', icon: '🦋' },
  { id: 'nostr', name: 'Nostr', handle: '@boloposter', accent: '#7c3aed', limits: 'Unlimited · lightning zaps · decentralized', icon: '🟣' },
  { id: 'lens', name: 'Lens Protocol', handle: '@boloposter', accent: '#00ff88', limits: 'Unlimited · web3 · Polygon · NFT profiles', icon: '🌿' },
  { id: 'farcaster', name: 'Farcaster', handle: '@boloposter', accent: '#0052ff', limits: '320 chars · 4 media · 1min · Optimism', icon: '🔮' },
];

const PROMPT_TEMPLATES = [
  { id: 'launch', label: 'Product Launch', prompt: 'Write a launch announcement for {product_name}. Highlight: {key_features}. Tone: {tone}. Include CTA: {cta}. Platform: {platform}.' },
  { id: 'thread', label: 'X Thread', prompt: 'Create a {count}-tweet thread about {topic}. Each tweet under 280 chars. Hook in tweet 1. Value in middle. CTA in last.' },
  { id: 'carousel', label: 'LinkedIn Carousel', prompt: 'Design a {slides}-slide LinkedIn carousel about {topic}. Slide titles + bullet points. Professional tone.' },
  { id: 'reel-script', label: 'Reel/TikTok Script', prompt: 'Write a {seconds}s video script for {topic}. Hook (0-3s), value (3-{mid}s), CTA ({end}s). Include visual cues.' },
  { id: 'repurpose', label: 'Cross-Platform Repurpose', prompt: 'Adapt this content for {platforms}: "{original}". Keep core message, optimize format per platform.' },
];

export default function StudioPage() {
  const [mode, setMode] = useState<'text' | 'image'>('text');
  const [selectedModel, setSelectedModel] = useState(AI_MODELS[0].id);
  const [prompt, setPrompt] = useState('');
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>(['x', 'linkedin']);
  const [results, setResults] = useState<Record<string, string>>({});
  const [generating, setGenerating] = useState<Record<string, boolean>>({});
  const [template, setTemplate] = useState('');

  const availableModels = useMemo(() => AI_MODELS.filter(m => m.type === mode), [mode]);
  const selectedModelObj = availableModels.find(m => m.id === selectedModel) || availableModels[0];

  const handleGenerate = async (platformId: string) => {
    setGenerating(prev => ({ ...prev, [platformId]: true }));
    await new Promise(r => setTimeout(r, 1500));
    const platform = PLATFORMS.find(p => p.id === platformId)!;
    const mockResult = generateMockContent(prompt, platform);
    setResults(prev => ({ ...prev, [platformId]: mockResult }));
    setGenerating(prev => ({ ...prev, [platformId]: false }));
  };

  const handleGenerateAll = () => {
    selectedPlatforms.forEach(p => handleGenerate(p));
  };

  return (
    <>
      {/* Main content */}
        <div className="w-full min-w-0">
          <div className="p-4 md:p-6 space-y-6">
            {/* Title row */}
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-[22px] font-bold tracking-tight">AI Studio</h1>
                <p className="text-[13px] text-white/40 mt-0.5">Generate content across all platforms with local and cloud models.</p>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex bg-white/5 border border-white/10 rounded-lg p-0.5">
                  <button onClick={() => setMode('text')} className={`px-3 py-1.5 text-[12px] font-medium rounded-md ${mode === 'text' ? 'bg-white/10 text-white' : 'text-white/40'}`}>
                    <Image className="w-3.5 h-3.5 mr-1.5 inline" /> Text
                  </button>
                  <button onClick={() => setMode('image')} className={`px-3 py-1.5 text-[12px] font-medium rounded-md ${mode === 'image' ? 'bg-white/10 text-white' : 'text-white/40'}`}>
                    <Video className="w-3.5 h-3.5 mr-1.5 inline" /> Image
                  </button>
                </div>
              </div>
            </div>

            <div className="grid lg:grid-cols-[1fr_380px] gap-6">
              {/* Left: Prompt & Generation */}
              <div className="space-y-4">
                {/* Model selector */}
                <div className="bg-white/5 border border-white/10 rounded-xl p-4">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[11px] text-white/40 uppercase tracking-wide font-mono">Model</span>
                    <span className="text-[11px] text-emerald-400 font-mono">{selectedModelObj.provider} · {selectedModelObj.name}</span>
                  </div>
                  <select
                    value={selectedModel}
                    onChange={e => setSelectedModel(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-[13px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa] focus:border-transparent"
                  >
                    {availableModels.map(m => (
                      <option key={m.id} value={m.id}>{m.name} <span className="text-white/30">({m.provider})</span></option>
                    ))}
                  </select>
                </div>

                {/* Prompt templates */}
                <div className="bg-white/5 border border-white/10 rounded-xl p-4">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[11px] text-white/40 uppercase tracking-wide font-mono">Templates</span>
                    <button className="text-[11px] text-[#00d4aa] hover:underline">Save as template</button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {PROMPT_TEMPLATES.map(t => (
                      <button
                        key={t.id}
                        onClick={() => { setPrompt(t.prompt); setTemplate(t.id); }}
                        className={`px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors ${template === t.id ? 'bg-[#00d4aa]/20 border border-[#00d4aa]/30 text-white' : 'bg-white/5 border border-white/10 text-white/70 hover:border-white/20'}`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Prompt editor */}
                <div className="bg-white/5 border border-white/10 rounded-xl overflow-hidden">
                  <div className="p-4 border-b border-white/10 flex items-center justify-between">
                    <span className="text-[11px] text-white/40 uppercase tracking-wide font-mono">Prompt</span>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-white/40 font-mono">{prompt.length} chars</span>
                      <button className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 transition-colors">
                        <Zap className="w-4 h-4 text-white/50" />
                      </button>
                    </div>
                  </div>
                  <textarea
                    value={prompt}
                    onChange={e => { setPrompt(e.target.value); setTemplate(''); }}
                    placeholder='Describe what you want to create... e.g., "Announce our new Bolt AI engine launch for X and LinkedIn. Professional tone, include key metrics."'
                    className="w-full h-[160px] p-4 bg-transparent resize-none text-[14px] placeholder:text-white/30 focus:outline-none font-sans"
                    spellCheck={false}
                  />
                </div>

                {/* Platform selection */}
                <div className="bg-white/5 border border-white/10 rounded-xl p-4">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[11px] text-white/40 uppercase tracking-wide font-mono">Target Platforms</span>
                    <label className="flex items-center gap-2 text-[12px] text-white/60 cursor-pointer">
                      <input type="checkbox" checked={selectedPlatforms.length === PLATFORMS.length} onChange={e => setSelectedPlatforms(e.target.checked ? PLATFORMS.map(p => p.id) : [])} className="w-4 h-4 accent-[#00d4aa]" /> Select all
                    </label>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                    {PLATFORMS.map(p => (
                      <label key={p.id} className={`flex items-center gap-2 px-3 py-2 rounded-lg border transition-colors cursor-pointer ${selectedPlatforms.includes(p.id) ? 'bg-white/5 border-white/10' : 'bg-transparent border-transparent hover:bg-white/5'}`}>
                        <input type="checkbox" checked={selectedPlatforms.includes(p.id)} onChange={e => setSelectedPlatforms(e.target.checked ? [...selectedPlatforms, p.id] : selectedPlatforms.filter(x => x !== p.id))} className="w-4 h-4 accent-[#00d4aa]" />
                        <span className="w-6 h-6 rounded flex items-center justify-center text-[10px] font-bold" style={{ background: p.accent }}>{p.icon}</span>
                        <span className="text-[12px] font-medium">{p.name}</span>
                        <span className="text-[10px] text-white/30 ml-auto">{p.limits}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Generate actions */}
                <div className="flex gap-3">
                  <button onClick={handleGenerateAll} disabled={!prompt.trim() || selectedPlatforms.length === 0} className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-[#00d4aa] text-white text-[13px] font-semibold hover:bg-[#00b894] transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                    <Sparkles className="w-4 h-4" /> Generate for {selectedPlatforms.length} platforms
                  </button>
                  <button className="px-4 py-3 rounded-lg bg-white/5 border border-white/10 text-white text-[13px] font-semibold hover:bg-white/10 transition-colors">
                    <SlidersHorizontal className="w-4 h-4 mr-1.5 inline" /> Settings
                  </button>
                </div>
              </div>

              {/* Right: Results */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-white/40 uppercase tracking-wide font-mono">Generated Content</span>
                  {Object.keys(results).length > 0 && (
                    <span className="text-[11px] text-white/40 font-mono">{Object.keys(results).length} results</span>
                  )}
                </div>
                {Object.keys(results).length === 0 ? (
                  <div className="bg-white/5 border border-white/10 rounded-xl p-8 text-center">
                    <Sparkles className="w-12 h-12 mx-auto text-white/10 mb-3" />
                    <p className="text-white/40">Enter a prompt and select platforms to generate content.</p>
                    <p className="text-[12px] text-white/30 mt-1">Results appear here as individual platform cards.</p>
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[60vh] overflow-y-auto">
                    {selectedPlatforms.map(platformId => {
                      const platform = PLATFORMS.find(p => p.id === platformId)!;
                      const content = results[platformId];
                      const isGenerating = generating[platformId];
                      return (
                        <motion.div
                          key={platformId}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="bg-white/5 border border-white/10 rounded-xl overflow-hidden"
                        >
                          <div className="p-4 border-b border-white/10 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="w-7 h-7 rounded flex items-center justify-center text-[10px] font-bold" style={{ background: platform.accent }}>{platform.icon}</span>
                              <div>
                                <span className="font-medium">{platform.name}</span>
                                <span className="text-[11px] text-white/40 ml-2">· {platform.handle}</span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              {isGenerating && <span className="text-[11px] text-amber-400 flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" /> Generating…</span>}
                              {content && !isGenerating && (
                                <>
                                  <button className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 transition-colors" title="Copy">
                                    <Copy className="w-4 h-4 text-white/60 hover:text-white" />
                                  </button>
                                  <button className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 transition-colors" title="Regenerate">
                                    <RotateCw className="w-4 h-4 text-white/60 hover:text-white" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                          <div className="p-4">
                            {isGenerating ? (
                              <div className="h-24 bg-white/3 rounded-lg animate-pulse" />
                            ) : content ? (
                              <div className="font-mono text-[13px] leading-relaxed whitespace-pre-wrap text-white/90">{content}</div>
                            ) : (
                              <button onClick={() => handleGenerate(platformId)} className="w-full py-6 text-center text-white/40 hover:text-white font-mono text-[12px]">
                                Generate for {platform.name}
                              </button>
                            )}
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
    </>
  );
}

function generateMockContent(prompt: string, platform: typeof PLATFORMS[0]): string {
  const topic = prompt.split('.')[0] || prompt;
  const templates: Record<string, string> = {
    // Tier 1: Major Platforms
    x: `🚀 ${topic}

Key highlights:
• Feature 1
• Feature 2
• Feature 3

🔗 Link in bio

#AI #ProductLaunch #Innovation`,
    instagram: `✨ ${topic}

Our team has been working tirelessly to bring this to life. Here's what makes it special:

🎯 Feature 1
🎯 Feature 2
🎯 Feature 3

Swipe left for behind-the-scenes! ➡️

#AI #Launch #BehindTheScenes #Innovation #Tech`,
    linkedin: `I'm thrilled to announce: ${topic}

After months of development, we're excited to share what we've built.

🔑 Key innovations:
• Feature 1 with measurable impact
• Feature 2 solving real problems
• Feature 3 enabling new workflows

This wouldn't be possible without our incredible team. Thank you to everyone who contributed.

What excites you most about this launch? Let me know in the comments 👇

#AI #ProductLaunch #Innovation #Leadership`,
    threads: `🧵 ${topic}

1/ This is a game-changer. Here's why...

2/ Feature 1: [Details]

3/ Feature 2: [Details]

4/ Feature 3: [Details]

5/ The impact: [Metrics]

6/ What's next: [Roadmap]

👇 Thread continues below

#AI #Innovation #Thread`,
    // Tier 2: Video & Short-form
    tiktok: `POV: You just launched the future of AI content 🤯

${topic}

Here's the breakdown:
1️⃣ Hook: The problem we solve
2️⃣ Demo: See it in action
3️⃣ Result: The transformation

Link in bio to try it free! 🔗

#AI #Tech #Launch #Innovation #StartupLife`,
    youtube: `Title: ${topic} — Full Breakdown

In this video, we dive deep into our latest launch.

TIMESTAMPS:
0:00 - Introduction
1:30 - The Problem
3:45 - Our Solution
7:20 - Live Demo
12:00 - Results & Metrics
15:30 - What's Next

👇 RESOURCES MENTIONED:
• Link 1
• Link 2
• Link 3

SUBSCRIBE for more AI content! 🔔

#AI #ProductLaunch #Tech #Innovation`,
    facebook: `🎉 BIG NEWS! ${topic}

We've been working on this for months and we're finally ready to share it with you!

Here's what's new:
✨ Feature 1
✨ Feature 2
✨ Feature 3

We'd love to hear your thoughts — drop a comment below! 👇

Learn more: [Link]

#AI #Launch #Innovation #Team`,
    snapchat: `✨ ${topic} ✨

Swipe up for the full story! 👆

Behind the scenes 🎬
Feature drops 🚀
Team reactions 😱

#AI #Launch #Tech`,
    // Tier 3: Professional & Creative
    pinterest: `✨ ${topic} ✨

Save this pin for later! 📌

🎯 Feature 1: [Details]
🎯 Feature 2: [Details]
🎯 Feature 3: [Details]

Perfect for [use case]! 

#AI #Innovation #Tech #Productivity`,
    reddit: `🚀 ${topic}

Hey r/[subreddit]! We've been building something special and wanted to share with this community.

**What it does:**
• Feature 1: [Technical details]
• Feature 2: [Technical details]
• Feature 3: [Technical details]

**Why it matters:** [Context & impact]

**Tech stack:** [Details]

Happy to answer questions in the comments! 👇

#AI #OpenSource #Innovation`,
    medium: `${topic}

After months of development, we're excited to share what we've built.

## The Problem
[Context about the problem space]

## Our Solution
Feature 1: [Details]
Feature 2: [Details]
Feature 3: [Details]

## The Impact
[Metrics and results]

## What's Next
[Roadmap and future plans]

Thanks for reading! 👏 Follow for more updates.`,
    substack: `**${topic}**

Hey there! 👋

We've got some exciting news to share today.

**What's new:**
• Feature 1 — [Details]
• Feature 2 — [Details]
• Feature 3 — [Details]

**Why this matters:** [Context]

**What's coming next:** [Roadmap]

Thanks for being part of this journey! Reply to this email — I read every response.

— The Team`,
    // Tier 4: Developer & Tech
    github: `# ${topic}

## Overview
[Brief description of the release]

## Features
- ✨ Feature 1: [Details]
- ✨ Feature 2: [Details]
- ✨ Feature 3: [Details]

## Installation
\`\`\`bash
npm install @boloposter/ai-engine
\`\`\`

## Breaking Changes
[List any breaking changes]

## Full Changelog
See [CHANGELOG.md](CHANGELOG.md)

---

**Contributors:** Thanks to everyone who contributed! 🙌`,
    devto: `${topic}

#ai #productivity #innovation #launch

After months of development, we're excited to share what we've built!

## The Problem
[Context about the problem space]

## Our Solution
Feature 1: [Details]
Feature 2: [Details]
Feature 3: [Details]

## The Impact
[Metrics and results]

## What's Next
[Roadmap and future plans]

Thanks for reading! 🙌 Follow for more updates.`,
    hashnode: `${topic}

After months of development, we're excited to share what we've built!

## The Problem
[Context about the problem space]

## Our Solution
- Feature 1: [Details]
- Feature 2: [Details]
- Feature 3: [Details]

## The Impact
[Metrics and results]

## What's Next
[Roadmap and future plans]

Thanks for reading! 👏 Follow for more updates.`,
    // Tier 5: Audio & Live Streaming
    spotify: `🎙️ New Episode: ${topic}

In this episode, we dive deep into [topic].

**Timestamps:**
0:00 - Intro
5:00 - The Problem
15:00 - Our Solution
30:00 - Live Demo
45:00 - Results & Metrics
60:00 - What's Next

**Links mentioned:**
• Link 1
• Link 2
• Link 3

Subscribe for more! 🔔`,
    twitch: `🔴 LIVE: ${topic}

We're building the future of AI content in real-time!

!discord - Join our community
!github - Check out the repo
!schedule - When we're live next

Drop a follow! 💜 #AI #Coding #Innovation`,
    'youtube-live': `🔴 PREMIERE: ${topic} — Live Deep Dive

Join us live as we break down our latest launch!

**Agenda:**
▸ Introduction & Context
▸ Live Demo
▸ Q&A Session
▸ What's Next

**Super Chat enabled** — Ask your questions!

Set a reminder! 🔔 #AI #Live #Innovation`,
    // Tier 6: Regional Platforms
    weibo: `🚀 ${topic} 

重磅发布！经过数月打磨，我们终于要和大家见面了。

核心亮点：
✨ 功能1：[详情]
✨ 功能2：[详情]
✨ 功能3：[详情]

这将彻底改变[领域]的游戏规则。链接在主页 👉

#AI #创新 #科技 #发布`,
    bilibili: `📺 ${topic} —— 深度解析

大家好！这是我们最新的发布，包含：

🎯 核心功能1：[技术细节]
🎯 核心功能2：[技术细节]
🎯 核心功能3：[技术细节]

时间轴：
0:00 介绍
5:00 问题背景
15:00 解决方案
30:00 实战演示
45:00 效果展示
60:00 未来规划

三连支持！👍💰🔁 #AI #技术 #创新`,
    xiaohongshu: `✨ ${topic} ✨

姐妹们！我们家新品终于上线啦！😭

重点来了：
✨ 功能1：[痛点解决]
✨ 功能2：[效率提升]
✨ 功能3：[体验升级]

真心推荐给所有[目标人群]！链接在主页👉

#AI #效率工具 #新品发布 #科技改变生活`,
    // Tier 7: Emerging/Decentralized
    mastodon: `🚀 ${topic}

After months of development, we're excited to share what we've built! 

Key features:
• Feature 1: [Details]
• Feature 2: [Details]
• Feature 3: [Details]

This is federated — follow us on any instance! 🐘

#AI #Innovation #Fediverse #OpenSource`,
    bluesky: `🦋 ${topic}

We've been building something special and it's finally ready to share.

✨ Feature 1: [Details]
✨ Feature 2: [Details]
✨ Feature 3: [Details]

Built on AT Protocol. Your data, your rules.

#AI #Innovation #ATProto #Decentralized`,
    nostr: `🟣 ${topic}

gm! We've shipped something new. ⚡

• Feature 1: [Details]
• Feature 2: [Details]
• Feature 3: [Details]

Zaps appreciated! ⚡ nostr:note1...

#AI #Nostr #Bitcoin #Innovation`,
    lens: `🌿 ${topic}

New publication on Lens! ✨

Collect this post to support the work. 💎

Features:
• Feature 1: [Details]
• Feature 2: [Details]
• Feature 3: [Details]

Built on Polygon. Your content, your social graph.

#AI #LensProtocol #Web3 #Innovation`,
    farcaster: `🔮 ${topic}

We've been building in public and it's finally live!

✨ Feature 1: [Details]
✨ Feature 2: [Details]
✨ Feature 3: [Details]

Frames coming soon! 🖼️

#AI #Farcaster #Web3 #Innovation`,
  };
  return templates[platform.id] || `Content for ${platform.name}:\n\n${prompt}`;
}