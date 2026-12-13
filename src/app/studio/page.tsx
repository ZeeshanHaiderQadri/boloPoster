'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  AlertCircle,
  Check,
  Copy,
  GripVertical,
  Image as ImageIcon,
  Loader2,
  RotateCw,
  Send,
  Sparkles,
  Wand2,
} from 'lucide-react'
import clsx from 'clsx'
import { toast } from 'sonner'
import { PLATFORM_CATALOG } from '@/lib/platform-catalog'

interface AiModel {
  id: string
  provider: string
  model: string
  label: string
  type: 'text' | 'image'
}

interface AiProvider {
  id: string
  label: string
  configured: boolean
  reachable: boolean
  detail: string
}

interface ConnectedAccount {
  id: string
  provider: string
  accountName: string | null
  accountHandle: string | null
}

interface GeneratedResult {
  platform: string
  content?: string
  image?: { url?: string; data?: string; mimeType: string }
  error?: string
}

const PROMPT_TEMPLATES = [
  {
    id: 'launch',
    label: 'Product Launch',
    prompt: 'Announce a new product. Say what it does, who it is for and what makes it different. End with one clear call to action.',
  },
  {
    id: 'thread',
    label: 'X Thread',
    prompt: 'Write a thread of about six posts. The first post hooks, the middle posts carry the value, the last one asks for a reply.',
  },
  {
    id: 'carousel',
    label: 'LinkedIn Carousel',
    prompt: 'Write a carousel of about six slides. Give every slide a title and two short bullets.',
  },
  {
    id: 'reel',
    label: 'Reel / TikTok Script',
    prompt: 'Write a script for a thirty second video. Hook in the first three seconds, then the payoff, then the call to action. Include visual cues.',
  },
  {
    id: 'repurpose',
    label: 'Cross-Platform Repurpose',
    prompt: 'Rewrite the content that is given below for this platform. Keep the core message and change the format, the length and the tone for the platform.',
  },
]

const PLATFORM_BY_ID = new Map(PLATFORM_CATALOG.map((platform) => [platform.id, platform]))
const SPLIT_STORAGE_KEY = 'bolo-studio-split'

async function readError(response: Response) {
  try {
    const data = await response.json()
    return data.error || 'The request could not be completed.'
  } catch {
    return 'The local server returned an unexpected response.'
  }
}

export default function StudioPage() {
  const [models, setModels] = useState<AiModel[]>([])
  const [providers, setProviders] = useState<AiProvider[]>([])
  const [accounts, setAccounts] = useState<ConnectedAccount[]>([])
  const [mode, setMode] = useState<'text' | 'image'>('text')
  const [modelId, setModelId] = useState('')
  const [prompt, setPrompt] = useState('')
  const [tone, setTone] = useState('')
  const [selectedAccounts, setSelectedAccounts] = useState<string[]>([])
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([])
  const [platformSearch, setPlatformSearch] = useState('')
  const [results, setResults] = useState<GeneratedResult[]>([])
  const [generating, setGenerating] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [split, setSplit] = useState(50)
  const containerRef = useRef<HTMLDivElement>(null)
  const draggingRef = useRef(false)

  useEffect(() => {
    const stored = Number(window.localStorage.getItem(SPLIT_STORAGE_KEY))
    if (Number.isFinite(stored) && stored >= 20 && stored <= 80) setSplit(stored)
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [modelResponse, accountResponse] = await Promise.all([
        fetch('/api/ai/models', { cache: 'no-store' }),
        fetch('/api/oauth/accounts', { cache: 'no-store' }),
      ])
      if (!modelResponse.ok) throw new Error(await readError(modelResponse))
      if (!accountResponse.ok) throw new Error(await readError(accountResponse))

      const modelData = await modelResponse.json()
      const accountData = await accountResponse.json()
      setModels(modelData.models || [])
      setProviders(modelData.providers || [])
      setAccounts(accountData.accounts || [])

      const first = (modelData.models || []).find((model: AiModel) => model.type === 'text')
      if (first) setModelId(first.id)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load the studio.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const availableModels = useMemo(
    () => models.filter((model) => model.type === mode),
    [models, mode],
  )

  useEffect(() => {
    if (!availableModels.length) return
    if (!availableModels.some((model) => model.id === modelId)) {
      setModelId(availableModels[0].id)
    }
  }, [availableModels, modelId])

  const providerStatus = useMemo(
    () => new Map(providers.map((provider) => [provider.id, provider])),
    [providers],
  )

  function updateSplit(next: number) {
    const clamped = Math.min(80, Math.max(20, Math.round(next)))
    setSplit(clamped)
    window.localStorage.setItem(SPLIT_STORAGE_KEY, String(clamped))
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    draggingRef.current = true
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current || !containerRef.current) return
    const rect = containerRef.current.getBoundingClientRect()
    updateSplit(((event.clientX - rect.left) / rect.width) * 100)
  }

  function onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    draggingRef.current = false
    event.currentTarget.releasePointerCapture?.(event.pointerId)
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      updateSplit(split - 2)
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      updateSplit(split + 2)
    } else if (event.key === 'Home') {
      event.preventDefault()
      updateSplit(50)
    }
  }

  function toggleAccount(id: string) {
    setSelectedAccounts((current) =>
      current.includes(id) ? current.filter((accountId) => accountId !== id) : [...current, id],
    )
  }

  function togglePlatform(platformId: string) {
    setSelectedPlatforms((current) =>
      current.includes(platformId)
        ? current.filter((id) => id !== platformId)
        : [...current, platformId],
    )
  }

  const connectedPlatforms = useMemo(
    () => new Set(accounts.map((account) => account.provider)),
    [accounts],
  )

  const visiblePlatforms = useMemo(() => {
    const term = platformSearch.trim().toLowerCase()
    return PLATFORM_CATALOG.filter((platform) => {
      if (!term) return true
      return platform.name.toLowerCase().includes(term) || platform.description.toLowerCase().includes(term)
    }).slice(0, 24)
  }, [platformSearch])

  const targetPlatforms = useMemo(
    () => Array.from(new Set([
      ...selectedPlatforms,
      ...selectedAccounts
        .map((id) => accounts.find((account) => account.id === id)?.provider)
        .filter((provider): provider is string => Boolean(provider)),
    ])),
    [selectedPlatforms, selectedAccounts, accounts],
  )

  async function generate() {
    if (!prompt.trim()) {
      toast.error('Describe what you want to write about.')
      return
    }
    if (!modelId) {
      toast.error('No model is available. Connect one in Settings.')
      return
    }
    if (!targetPlatforms.length) {
      toast.error('Choose at least one account to write for.')
      return
    }

    setGenerating(true)
    setResults([])
    try {
      const response = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: modelId,
          prompt,
          mode,
          platforms: targetPlatforms,
          tone: tone.trim() || undefined,
        }),
      })
      if (!response.ok) throw new Error(await readError(response))
      const data = await response.json()
      setResults(data.results || [])
      const failures = (data.results || []).filter((result: GeneratedResult) => result.error).length
      if (failures) toast.error(`${failures} post${failures === 1 ? '' : 's'} could not be written.`)
      else toast.success('Content ready.')
    } catch (generateError) {
      toast.error(generateError instanceof Error ? generateError.message : 'The content could not be generated.')
    } finally {
      setGenerating(false)
    }
  }

  async function copyResult(result: GeneratedResult) {
    if (!result.content) return
    try {
      await navigator.clipboard.writeText(result.content)
      toast.success('Copied.')
    } catch {
      toast.error('Clipboard access is unavailable in this browser.')
    }
  }

  async function publishResult(result: GeneratedResult) {
    if (!result.content) return
    const account = accounts.find((entry) => entry.provider === result.platform)
    if (!account) {
      toast.error('No connected account for this platform.')
      return
    }
    try {
      const createResponse = await fetch('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: result.content, mediaUrls: [], accountIds: [account.id] }),
      })
      if (!createResponse.ok) throw new Error(await readError(createResponse))
      const created = await createResponse.json()

      const publishResponse = await fetch(`/api/posts/${created.post.id}/publish`, { method: 'POST' })
      if (!publishResponse.ok) throw new Error(await readError(publishResponse))
      const outcome = await publishResponse.json()
      if (outcome.failed > 0) {
        toast.error(outcome.deliveries?.[0]?.error || 'The post could not be published.')
      } else {
        toast.success(`Published to ${account.accountHandle || account.accountName || result.platform}.`)
      }
    } catch (publishError) {
      toast.error(publishError instanceof Error ? publishError.message : 'The post could not be published.')
    }
  }

  return (
    <div className="w-full min-w-0">
      <div className="p-4 md:p-6 space-y-6">
        {/* Title row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[22px] font-bold tracking-tight">AI Studio</h1>
            <p className="text-[13px] text-white/40 mt-0.5">Generate content across your connected accounts with local and cloud models.</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex bg-white/5 border border-white/10 rounded-lg p-0.5">
              <button
                onClick={() => setMode('text')}
                className={clsx('px-3 py-1.5 text-[12px] font-medium rounded-md flex items-center gap-1.5', mode === 'text' ? 'bg-white/10 text-white' : 'text-white/40 hover:text-white')}
              >
                <Wand2 className="w-3.5 h-3.5" /> Text
              </button>
              <button
                onClick={() => setMode('image')}
                className={clsx('px-3 py-1.5 text-[12px] font-medium rounded-md flex items-center gap-1.5', mode === 'image' ? 'bg-white/10 text-white' : 'text-white/40 hover:text-white')}
              >
                <ImageIcon className="w-3.5 h-3.5" /> Image
              </button>
            </div>
            <button
              onClick={() => updateSplit(50)}
              title="Reset the layout to half and half"
              className="px-3 py-1.5 text-[12px] font-medium rounded-lg border border-white/10 text-white/50 hover:text-white"
            >
              50 / 50
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-400/20 bg-red-400/5 p-4 text-[13px] text-red-200 flex items-center justify-between gap-4">
            <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" />{error}</span>
            <button onClick={() => void load()} className="shrink-0 rounded-lg border border-white/15 px-3 py-1.5 text-[12px] hover:bg-white/10">Try again</button>
          </div>
        )}

        {/* Split workspace */}
        <div ref={containerRef} className="flex items-stretch">
          {/* Left pane */}
          <div style={{ width: `${split}%` }} className="min-w-0 pr-2">
            <div className="space-y-4">
              {/* Model */}
              <div className="bg-white/5 border border-white/10 rounded-xl p-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[11px] text-white/40 uppercase tracking-wide font-mono">Model</span>
                  {providers.length > 0 && (
                    <span className="text-[11px] text-white/35 font-mono">
                      {providers.filter((provider) => provider.reachable).length}/{providers.length} reachable
                    </span>
                  )}
                </div>
                <select
                  value={modelId}
                  onChange={(event) => setModelId(event.target.value)}
                  disabled={loading || availableModels.length === 0}
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-[13px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa] focus:border-transparent disabled:opacity-50"
                >
                  {availableModels.length === 0 && <option>{loading ? 'Looking for models…' : 'No model is configured'}</option>}
                  {availableModels.map((model) => (
                    <option key={model.id} value={model.id}>{model.label} · {model.provider}</option>
                  ))}
                </select>
                {providers.some((provider) => !provider.reachable) && (
                  <p className="mt-2 text-[11px] leading-5 text-white/35">
                    {providers.filter((provider) => !provider.reachable).map((provider) => `${provider.label}: ${provider.detail}`).join(' · ')}
                  </p>
                )}
              </div>

              {/* Templates */}
              <div className="bg-white/5 border border-white/10 rounded-xl p-4">
                <span className="text-[11px] text-white/40 uppercase tracking-wide font-mono">Templates</span>
                <div className="mt-3 flex flex-wrap gap-2">
                  {PROMPT_TEMPLATES.map((template) => (
                    <button
                      key={template.id}
                      onClick={() => setPrompt(template.prompt)}
                      className="px-3 py-1.5 bg-white/5 border border-white/10 rounded-lg text-[12px] font-medium text-white/70 hover:border-white/20 hover:text-white transition-colors"
                    >
                      {template.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Prompt */}
              <div className="bg-white/5 border border-white/10 rounded-xl overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
                  <span className="text-[11px] text-white/40 uppercase tracking-wide font-mono">Prompt</span>
                  <span className="text-[11px] text-white/40 font-mono">{prompt.length} chars</span>
                </div>
                <textarea
                  value={prompt}
                  onChange={(event) => setPrompt(event.target.value)}
                  placeholder="Describe what you want to write about, for example: announce our new AI content engine for social media managers, professional tone, include a call to action."
                  className="w-full h-[140px] p-4 bg-transparent resize-none text-[14px] placeholder:text-white/30 focus:outline-none font-sans"
                  spellCheck={false}
                />
                <div className="px-4 pb-4">
                  <label className="text-[11px] text-white/40 uppercase tracking-wide font-mono block mb-1">Tone (optional)</label>
                  <input
                    type="text"
                    value={tone}
                    onChange={(event) => setTone(event.target.value)}
                    placeholder="professional, playful, urgent…"
                    className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-[13px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa]"
                  />
                </div>
              </div>

              {/* Targets */}
              <div className="bg-white/5 border border-white/10 rounded-xl p-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[11px] text-white/40 uppercase tracking-wide font-mono">Write for</span>
                  <a href="/connections" className="text-[11px] text-[#5ee7c6] hover:underline">Manage connections</a>
                </div>

                {accounts.length > 0 && (
                  <div className="mb-4">
                    <p className="text-[11px] text-white/30 mb-2">Your accounts · these can be published</p>
                    <div className="flex flex-wrap gap-2">
                      {accounts.map((account) => {
                        const meta = PLATFORM_BY_ID.get(account.provider)
                        const checked = selectedAccounts.includes(account.id)
                        return (
                          <label
                            key={account.id}
                            className={clsx(
                              'flex items-center gap-2 px-3 py-2 border rounded-lg cursor-pointer text-[12px] transition-colors',
                              checked ? 'bg-white/5 border-white/20' : 'bg-transparent border-white/10 hover:border-white/20',
                            )}
                          >
                            <input type="checkbox" checked={checked} onChange={() => toggleAccount(account.id)} className="w-4 h-4 accent-[#00d4aa]" />
                            <span
                              className="w-6 h-6 rounded flex items-center justify-center text-[10px] font-bold"
                              style={{ background: meta?.accent ?? '#374151' }}
                            >
                              {meta?.mark ?? '•'}
                            </span>
                            <span>{meta?.name ?? account.provider}</span>
                            <span className="text-[10px] text-white/35">{account.accountHandle || account.accountName || ''}</span>
                          </label>
                        )
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <p className="text-[11px] text-white/30 mb-2">Any platform · drafts you can copy or publish later</p>
                  <input
                    type="search"
                    value={platformSearch}
                    onChange={(event) => setPlatformSearch(event.target.value)}
                    placeholder="Search platforms"
                    className="w-full mb-2 px-3 py-1.5 bg-white/5 border border-white/10 rounded-lg text-[12px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa]"
                  />
                  <div className="flex flex-wrap gap-2 max-h-[168px] overflow-y-auto pr-1">
                    {visiblePlatforms.map((platform) => {
                      const checked = selectedPlatforms.includes(platform.id)
                      const connected = connectedPlatforms.has(platform.id)
                      return (
                        <button
                          key={platform.id}
                          type="button"
                          onClick={() => togglePlatform(platform.id)}
                          className={clsx(
                            'flex items-center gap-1.5 px-2.5 py-1.5 border rounded-lg text-[11px] transition-colors',
                            checked ? 'bg-white/5 border-white/25 text-white' : 'bg-transparent border-white/10 text-white/55 hover:border-white/20',
                          )}
                        >
                          <span
                            className="w-4 h-4 rounded flex items-center justify-center text-[8px] font-bold"
                            style={{ background: platform.accent }}
                          >
                            {platform.mark}
                          </span>
                          {platform.name}
                          {connected && <Check className="w-3 h-3 text-[#5ee7c6]" />}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => void generate()}
                  disabled={generating || !prompt.trim() || !modelId || targetPlatforms.length === 0}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-[#00d4aa] text-[#06231d] text-[13px] font-semibold hover:bg-[#5ee7c6] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  {generating ? 'Writing…' : `Generate for ${targetPlatforms.length} platform${targetPlatforms.length === 1 ? '' : 's'}`}
                </button>
              </div>
            </div>
          </div>

          {/* Draggable divider */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize the studio panels"
            aria-valuenow={split}
            aria-valuemin={20}
            aria-valuemax={80}
            tabIndex={0}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onDoubleClick={() => updateSplit(50)}
            onKeyDown={onKeyDown}
            className="group relative mx-2 flex w-4 shrink-0 cursor-col-resize items-center justify-center rounded-full focus:outline-none focus-visible:ring-1 focus-visible:ring-[#00d4aa]"
          >
            <div className="absolute inset-y-0 w-px bg-white/10 group-hover:bg-[#00d4aa]/40" />
            <div className="relative flex h-10 w-4 items-center justify-center rounded-full border border-white/10 bg-[#141419] text-white/30 group-hover:text-[#5ee7c6]">
              <GripVertical className="w-3 h-3" />
            </div>
          </div>

          {/* Right pane */}
          <div style={{ width: `${100 - split}%` }} className="min-w-0 pl-2">
            <div className="bg-white/5 border border-white/10 rounded-xl h-full">
              <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
                <span className="text-[11px] text-white/40 uppercase tracking-wide font-mono">Generated content</span>
                {results.length > 0 && <span className="text-[11px] text-white/40 font-mono">{results.length} results</span>}
              </div>
              <div className="p-4 space-y-3">
                {generating && (
                  <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-[13px] text-white/50">
                    <Loader2 className="w-4 h-4 animate-spin" /> The model is writing…
                  </div>
                )}

                {!generating && results.length === 0 && (
                  <div className="py-12 text-center">
                    <Sparkles className="w-10 h-10 mx-auto text-white/10 mb-3" />
                    <p className="text-white/40">Nothing generated yet.</p>
                    <p className="text-[12px] text-white/30 mt-1">Pick a model, describe the idea and generate.</p>
                  </div>
                )}

                {results.map((result) => {
                  const meta = PLATFORM_BY_ID.get(result.platform)
                  return (
                    <motion.div
                      key={result.platform}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="bg-white/5 border border-white/10 rounded-xl overflow-hidden"
                    >
                      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-7 h-7 rounded flex items-center justify-center text-[10px] font-bold shrink-0"
                            style={{ background: meta?.accent ?? '#374151' }}
                          >
                            {meta?.mark ?? '•'}
                          </span>
                          <div className="min-w-0">
                            <span className="font-medium text-[13px] block truncate">{meta?.name ?? result.platform}</span>
                            <span className="text-[11px] text-white/40">{meta?.limits}</span>
                          </div>
                        </div>
                        {!result.error && (
                          <div className="flex items-center gap-1">
                            {result.content && (
                              <button onClick={() => void copyResult(result)} title="Copy" className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 transition-colors">
                                <Copy className="w-4 h-4 text-white/60" />
                              </button>
                            )}
                            <button onClick={() => void generate()} title="Regenerate" className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 transition-colors">
                              <RotateCw className="w-4 h-4 text-white/60" />
                            </button>
                          </div>
                        )}
                      </div>
                      <div className="p-4">
                        {result.error ? (
                          <p className="flex items-start gap-2 text-[12px] text-red-300">
                            <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />{result.error}
                          </p>
                        ) : result.image ? (
                          <div>
                            {result.image.url && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={result.image.url} alt="Generated" className="w-full rounded-lg border border-white/10" />
                            )}
                            {result.image.data && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={`data:${result.image.mimeType};base64,${result.image.data}`} alt="Generated" className="w-full rounded-lg border border-white/10" />
                            )}
                          </div>
                        ) : (
                          <p className="text-[13px] leading-relaxed whitespace-pre-wrap text-white/90">{result.content}</p>
                        )}
                      </div>
                      {!result.error && result.content && connectedPlatforms.has(result.platform) && (
                        <div className="px-4 pb-4">
                          <button
                            onClick={() => void publishResult(result)}
                            className="inline-flex items-center gap-2 rounded-lg bg-[#00d4aa]/10 border border-[#00d4aa]/25 px-3 py-1.5 text-[12px] font-medium text-[#75e7c6] hover:bg-[#00d4aa]/20 transition-colors"
                          >
                            <Send className="w-3.5 h-3.5" /> Publish now
                          </button>
                        </div>
                      )}
                    </motion.div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
