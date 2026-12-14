'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Link2,
  Loader2,
  Paperclip,
  Plus,
  RotateCw,
  Save,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react'
import clsx from 'clsx'
import { toast } from 'sonner'
import { Dialog } from '@/components/ui/dialog'
import { PLATFORM_CATALOG } from '@/lib/platform-catalog'
import { composeTextOnImage } from '@/lib/studio/compose'
import { templatesByCategory, type StudioTemplate } from '@/lib/studio/templates'

type StudioMode = 'post' | 'text' | 'image' | 'html'

interface AiModel {
  id: string
  provider: string
  model: string
  label: string
  type: 'text' | 'image'
  /** Whether the model can also draw. */
  draws?: boolean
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

interface LibraryFile {
  id: string
  name: string
  type: string
  url: string
  mimeType: string
}

interface Draft {
  id: string
  title: string | null
  content: string
  mode: string
  html: string | null
  imageUrl: string | null
  tone: string | null
  platforms: string[]
  updatedAt: string
}

interface Attachment {
  url: string
  name: string
  kind: 'image' | 'video' | 'document'
}

interface GeneratedResult {
  platform: string
  content?: string
  html?: string
  image?: { url?: string; data?: string; mimeType: string }
  error?: string
  published?: 'PUBLISHING' | 'PUBLISHED' | 'FAILED'
  publishError?: string
}

const MODES: { id: StudioMode; label: string; hint: string }[] = [
  { id: 'post', label: 'Post with image', hint: 'Text and an image in one post' },
  { id: 'text', label: 'Text only', hint: 'Just the words' },
  { id: 'image', label: 'Image only', hint: 'A picture without words' },
  { id: 'html', label: 'HTML', hint: 'A built document with a preview' },
]

async function readError(response: Response) {
  try {
    const data = await response.json()
    return data.error || 'The request could not be completed.'
  } catch {
    return 'The local server returned an unexpected response.'
  }
}

export default function StudioPage() {
  const [mode, setMode] = useState<StudioMode>('post')
  const [models, setModels] = useState<AiModel[]>([])
  const [providers, setProviders] = useState<AiProvider[]>([])
  const [modelId, setModelId] = useState('')
  const [imageModelId, setImageModelId] = useState('')
  const [modelOpen, setModelOpen] = useState(false)
  const [attachOpen, setAttachOpen] = useState(false)
  const [attachTab, setAttachTab] = useState<'library' | 'url'>('library')
  const [files, setFiles] = useState<LibraryFile[]>([])
  const [accounts, setAccounts] = useState<ConnectedAccount[]>([])
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [draftOpen, setDraftOpen] = useState(false)

  const [prompt, setPrompt] = useState('')
  const [tone, setTone] = useState('')
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [wrapText, setWrapText] = useState(true)
  const [wrapPosition, setWrapPosition] = useState<'top' | 'center' | 'bottom'>('center')
  const [selectedAccounts, setSelectedAccounts] = useState<string[]>([])
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([])
  const [results, setResults] = useState<GeneratedResult[]>([])
  const [generating, setGenerating] = useState(false)
  const [publishing, setPublishing] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [templateCategory, setTemplateCategory] = useState(templatesByCategory()[0]?.category ?? 'Launch')
  const [htmlPreview, setHtmlPreview] = useState(true)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const sliderRef = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    setError('')
    try {
      const [modelResponse, accountResponse, fileResponse, draftResponse] = await Promise.all([
        fetch('/api/ai/models', { cache: 'no-store' }),
        fetch('/api/oauth/accounts', { cache: 'no-store' }),
        fetch('/api/files?type=image', { cache: 'no-store' }),
        fetch('/api/drafts', { cache: 'no-store' }),
      ])

      if (modelResponse.ok) {
        const data = await modelResponse.json()
        setModels(data.models || [])
        setProviders(data.providers || [])
        const firstText = (data.models || []).find((model: AiModel) => model.type === 'text')
        const firstImage = (data.models || []).find((model: AiModel) => model.type === 'image')
        setModelId((current) => current || firstText?.id || '')
        setImageModelId((current) => current || firstImage?.id || '')
      }
      if (accountResponse.ok) {
        const data = await accountResponse.json()
        setAccounts(data.accounts || [])
      }
      if (fileResponse.ok) {
        const data = await fileResponse.json()
        setFiles(data.files || [])
      }
      if (draftResponse.ok) {
        const data = await draftResponse.json()
        setDrafts(data.drafts || [])
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load the studio.')
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const textModels = useMemo(() => models.filter((model) => model.type === 'text'), [models])
  // A model that lets the endpoint pick for itself is a text model and a
  // picture maker at the same time.
  const imageModels = useMemo(
    () => models.filter((model) => model.type === 'image' || model.draws),
    [models],
  )
  const activeModel = models.find((model) => model.id === (mode === 'image' ? imageModelId : modelId))
  const templateGroups = useMemo(() => templatesByCategory(), [])
  const connectedPlatforms = useMemo(
    () => new Set(accounts.map((account) => account.provider)),
    [accounts],
  )

  function toggleAccount(id: string) {
    setSelectedAccounts((current) =>
      current.includes(id) ? current.filter((accountId) => accountId !== id) : [...current, id],
    )
  }

  function togglePlatform(id: string) {
    setSelectedPlatforms((current) =>
      current.includes(id) ? current.filter((platformId) => platformId !== id) : [...current, id],
    )
  }

  function applyTemplate(template: StudioTemplate) {
    setPrompt(template.prompt)
    toast.success(`${template.label} template applied.`)
  }

  function addAttachment(attachment: Attachment) {
    setAttachments((current) => [...current.filter((entry) => entry.url !== attachment.url), attachment])
    setAttachOpen(false)
  }

  async function uploadFile(file: File) {
    const body = new FormData()
    body.append('file', file)
    try {
      const response = await fetch('/api/files', { method: 'POST', body })
      if (!response.ok) throw new Error(await readError(response))
      const data = await response.json()
      const stored = data.file as LibraryFile
      setFiles((current) => [stored, ...current])
      addAttachment({
        url: stored.url,
        name: stored.name,
        kind: stored.type === 'video' ? 'video' : stored.type === 'image' ? 'image' : 'document',
      })
      toast.success(`${stored.name} attached.`)
    } catch (uploadError) {
      toast.error(uploadError instanceof Error ? uploadError.message : 'The file could not be uploaded.')
    }
  }

  /** Puts a picture the app made into the library. */
  async function uploadBlob(blob: Blob, name: string): Promise<LibraryFile> {
    const body = new FormData()
    body.append('file', new File([blob], `${name}.png`, { type: blob.type || 'image/png' }))
    body.append('name', name)
    const response = await fetch('/api/files', { method: 'POST', body })
    if (!response.ok) throw new Error(await readError(response))
    const data = await response.json()
    const stored = data.file as LibraryFile
    setFiles((current) => [stored, ...current])
    return stored
  }

  async function generate() {
    if (!prompt.trim()) {
      toast.error('Describe what you want to write about.')
      return
    }
    const model = mode === 'image' ? imageModelId : modelId
    if (!model) {
      toast.error(mode === 'image' ? 'No image model is configured.' : 'No model is configured.')
      return
    }

    const platforms = Array.from(new Set([
      ...selectedPlatforms,
      ...selectedAccounts
        .map((id) => accounts.find((account) => account.id === id)?.provider)
        .filter((provider): provider is string => Boolean(provider)),
    ]))
    if (!platforms.length) {
      toast.error('Choose a platform to write for.')
      return
    }

    setGenerating(true)
    setResults([])
    try {
      const image = attachments.find((attachment) => attachment.kind === 'image')
      const response = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          prompt,
          mode,
          platforms,
          tone: tone.trim() || undefined,
          imageUrl: mode === 'post' ? image?.url : undefined,
          wrapText: mode === 'post' ? wrapText : undefined,
          wrapPosition: mode === 'post' ? wrapPosition : undefined,
        }),
      })
      if (!response.ok) throw new Error(await readError(response))
      const data = await response.json()
      const generated = (data.results || []) as GeneratedResult[]

      // The words are drawn onto the picture itself, so the picture that goes
      // out carries them and needs nothing from the platform.
      if (mode === 'post' && wrapText) {
        const picture = attachments.find((attachment) => attachment.kind === 'image')
        if (picture) {
          await Promise.all(
            generated.map(async (result) => {
              if (!result.content) return
              try {
                const composed = await composeTextOnImage({
                  imageUrl: picture.url,
                  text: result.content,
                  position: wrapPosition,
                })
                const stored = await uploadBlob(composed.blob, 'post with text')
                URL.revokeObjectURL(composed.url)
                result.image = { url: stored.url, mimeType: stored.mimeType }
              } catch (composeError) {
                result.publishError =
                  composeError instanceof Error ? composeError.message : 'The picture could not be made.'
              }
            }),
          )
        }
      }

      setResults(generated)
      const failures = generated.filter((result: GeneratedResult) => result.error).length
      if (failures) toast.error(`${failures} post${failures === 1 ? '' : 's'} could not be written.`)
      else toast.success('Content ready.')
    } catch (generateError) {
      toast.error(generateError instanceof Error ? generateError.message : 'The content could not be generated.')
    } finally {
      setGenerating(false)
    }
  }

  async function publishResult(index: number) {
    const result = results[index]
    if (!result?.content && !result?.html) return

    const account = accounts.find((entry) => entry.provider === result.platform)
    if (!account) {
      toast.error(`No connected account for ${result.platform}.`)
      return
    }

    setPublishing(result.platform)
    try {
      // The picture of the result is the picture that goes out. Without one,
      // the attachments of the composer are used.
      const media = result.image?.url
        ? [result.image.url]
        : attachments.map((attachment) => attachment.url)

      const createResponse = await fetch('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: result.content ?? result.html ?? '',
          mediaUrls: media,
          accountIds: [account.id],
        }),
      })
      if (!createResponse.ok) throw new Error(await readError(createResponse))
      const created = await createResponse.json()

      const publishResponse = await fetch(`/api/posts/${created.post.id}/publish`, { method: 'POST' })
      if (!publishResponse.ok) throw new Error(await readError(publishResponse))
      const outcome = await publishResponse.json()

      if (outcome.failed > 0) {
        const reason = outcome.deliveries?.[0]?.error || 'The post could not be published.'
        setResults((current) => current.map((entry, position) =>
          position === index ? { ...entry, published: 'FAILED', publishError: reason } : entry,
        ))
        toast.error(reason)
      } else {
        setResults((current) => current.map((entry, position) =>
          position === index ? { ...entry, published: 'PUBLISHED' } : entry,
        ))
        toast.success(`Published to ${account.accountHandle || account.accountName || result.platform}.`)
      }
    } catch (publishError) {
      const message = publishError instanceof Error ? publishError.message : 'The post could not be published.'
      setResults((current) => current.map((entry, position) =>
        position === index ? { ...entry, published: 'FAILED', publishError: message } : entry,
      ))
      toast.error(message)
    } finally {
      setPublishing(null)
    }
  }

  async function publishAll() {
    const pending = results
      .map((result, index) => ({ result, index }))
      .filter(({ result }) => !result.published && !result.error && result.content)

    if (!pending.length) {
      toast.error('There is nothing to publish.')
      return
    }
    for (const { index } of pending) {
      await publishResult(index)
    }
  }

  async function saveDraft() {
    try {
      const response = await fetch('/api/drafts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: prompt,
          mode,
          tone: tone.trim() || null,
          imageUrl: attachments[0]?.url ?? null,
          platforms: Array.from(new Set([...selectedPlatforms, ...selectedAccounts])),
        }),
      })
      if (!response.ok) throw new Error(await readError(response))
      const data = await response.json()
      setDrafts((current) => [data.draft, ...current.filter((draft) => draft.id !== data.draft.id)])
      toast.success('Draft saved.')
    } catch (saveError) {
      toast.error(saveError instanceof Error ? saveError.message : 'The draft could not be saved.')
    }
  }

  function openDraft(draft: Draft) {
    setPrompt(draft.content)
    setMode((draft.mode as StudioMode) ?? 'post')
    setTone(draft.tone ?? '')
    if (draft.imageUrl) setAttachments([{ url: draft.imageUrl, name: 'image', kind: 'image' }])
    setDraftOpen(false)
    toast.success('Draft opened.')
  }

  async function removeDraft(draft: Draft) {
    try {
      const response = await fetch(`/api/drafts/${draft.id}`, { method: 'DELETE' })
      if (!response.ok) throw new Error(await readError(response))
      setDrafts((current) => current.filter((entry) => entry.id !== draft.id))
    } catch (removeError) {
      toast.error(removeError instanceof Error ? removeError.message : 'The draft could not be removed.')
    }
  }

  function scrollTemplates(direction: number) {
    sliderRef.current?.scrollBy({ left: direction * 320, behavior: 'smooth' })
  }

  return (
    <div className="w-full min-w-0">
      <div className="px-4 pt-5 md:px-6 md:pt-6">
        {/* Title row with Publish All */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5">
          <div>
            <h1 className="text-[22px] font-bold tracking-tight">AI Studio</h1>
            <p className="mt-0.5 text-[13px] text-white/40">
              Write once, shape it per platform, and publish it in one go.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setDraftOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-white/12 px-3 py-2 text-[12.5px] font-medium text-white/65 transition-colors hover:border-white/25 hover:text-white"
            >
              <FileText className="h-3.5 w-3.5" />
              Drafts{drafts.length ? ` · ${drafts.length}` : ''}
            </button>
            <button
              onClick={() => void publishAll()}
              disabled={publishing !== null || !results.some((result) => result.content && !result.published)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#00d4aa] px-4 py-2 text-[12.5px] font-semibold text-[#06231d] transition-colors hover:bg-[#5ee7c6] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {publishing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              Publish all
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-4 flex items-center justify-between gap-4 rounded-xl border border-red-400/20 bg-red-400/5 p-3 text-[13px] text-red-200">
            <span className="flex items-center gap-2"><AlertCircle className="h-4 w-4 shrink-0" />{error}</span>
            <button onClick={() => void load()} className="shrink-0 rounded-lg border border-white/15 px-3 py-1.5 text-[12px] hover:bg-white/10">Try again</button>
          </div>
        )}

        <div className="grid gap-5 pb-10 xl:grid-cols-2">
          {/* Composer */}
          <div className="space-y-4">
            {/* Mode */}
            <div className="flex flex-wrap gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] p-1">
              {MODES.map((entry) => (
                <button
                  key={entry.id}
                  onClick={() => setMode(entry.id)}
                  title={entry.hint}
                  className={clsx(
                    'rounded-lg px-3 py-2 text-[12px] font-medium transition-colors',
                    mode === entry.id ? 'bg-white/10 text-white' : 'text-white/45 hover:text-white/75',
                  )}
                >
                  {entry.label}
                </button>
              ))}
            </div>

            {/* Templates */}
            <section className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {templateGroups.map((group) => (
                    <button
                      key={group.category}
                      onClick={() => setTemplateCategory(group.category)}
                      className={clsx(
                        'rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium transition-colors',
                        templateCategory === group.category
                          ? 'bg-[#00d4aa]/15 text-[#75e7c6]'
                          : 'text-white/45 hover:text-white/75',
                      )}
                    >
                      {group.category}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => scrollTemplates(-1)} className="rounded-lg border border-white/10 p-1.5 text-white/50 hover:bg-white/10" title="Scroll left">
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button onClick={() => scrollTemplates(1)} className="rounded-lg border border-white/10 p-1.5 text-white/50 hover:bg-white/10" title="Scroll right">
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div ref={sliderRef} className="mt-3 flex gap-3 overflow-x-auto pb-2 scrollbar-hide">
                {templateGroups
                  .find((group) => group.category === templateCategory)
                  ?.templates.map((template) => (
                    <button
                      key={template.id}
                      onClick={() => applyTemplate(template)}
                      className="group w-[190px] shrink-0 overflow-hidden rounded-xl border border-white/10 bg-white/[0.02] text-left transition-colors hover:border-white/25"
                    >
                      <span
                        className="flex h-24 items-center justify-center text-2xl"
                        style={{ background: `linear-gradient(140deg, ${template.preview.from}, ${template.preview.via} 55%, ${template.preview.to})` }}
                      >
                        {template.preview.mark}
                      </span>
                      <span className="block p-3">
                        <span className="block text-[12.5px] font-medium">{template.label}</span>
                        <span className="mt-0.5 block text-[11px] leading-4 text-white/40">{template.description}</span>
                      </span>
                    </button>
                  ))}
              </div>
            </section>

            {/* Composer */}
            <section className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div className="relative">
                <textarea
                  value={prompt}
                  onChange={(event) => setPrompt(event.target.value)}
                  placeholder="What should the post be about? Describe it the way you would tell a colleague."
                  className="min-h-[132px] w-full resize-none bg-transparent pr-3 text-[14px] leading-relaxed outline-none placeholder:text-white/30"
                  spellCheck={false}
                />

                {/* The model picker sits in the corner of the input */}
                <div className="absolute bottom-2 right-2 flex items-center gap-2">
                  <div className="relative">
                    <button
                      onClick={() => setModelOpen((open) => !open)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-black/30 px-2.5 py-1.5 text-[11.5px] text-white/70 transition-colors hover:border-white/25"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#5ee7c6]" />
                      <span className="max-w-[140px] truncate">{activeModel?.label ?? 'Choose a model'}</span>
                      <ChevronDown className="h-3 w-3" />
                    </button>

                    {modelOpen && (
                      <>
                        <button className="fixed inset-0 z-10 cursor-default" onClick={() => setModelOpen(false)} aria-label="Close the model list" />
                        <div className="absolute bottom-11 right-0 z-20 max-h-[320px] w-[280px] overflow-y-auto rounded-xl border border-white/15 bg-[#141419] p-1.5 shadow-2xl">
                          {providers.map((provider) => {
                            const providerModels = (mode === 'image' ? imageModels : textModels).filter(
                              (model) => model.provider === provider.id,
                            )
                            if (!providerModels.length) return null
                            return (
                              <div key={provider.id} className="mb-1 last:mb-0">
                                <p className="px-2 py-1.5 text-[10px] uppercase tracking-wide text-white/30">
                                  {provider.label}
                                  {provider.reachable ? '' : ` · ${provider.detail}`}
                                </p>
                                {providerModels.map((model) => (
                                  <button
                                    key={model.id}
                                    onClick={() => {
                                      if (mode === 'image') setImageModelId(model.id)
                                      else setModelId(model.id)
                                      setModelOpen(false)
                                    }}
                                    className={clsx(
                                      'flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[12px] transition-colors',
                                      (mode === 'image' ? imageModelId : modelId) === model.id
                                        ? 'bg-[#00d4aa]/15 text-[#75e7c6]'
                                        : 'text-white/70 hover:bg-white/5',
                                    )}
                                  >
                                    <span className="min-w-0 flex-1 truncate">{model.label}</span>
                                    {(mode === 'image' ? imageModelId : modelId) === model.id && <Check className="h-3.5 w-3.5" />}
                                  </button>
                                ))}
                              </div>
                            )
                          })}
                          {(mode === 'image' ? imageModels : textModels).length === 0 && (
                            <p className="px-2 py-3 text-[12px] text-white/45">
                              {mode === 'image'
                                ? 'No image model is connected. Add one in Settings.'
                                : 'No model is connected. Add one in Settings.'}
                            </p>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Attachments */}
              {attachments.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {attachments.map((attachment) => (
                    <span key={attachment.url} className="inline-flex items-center gap-2 rounded-lg border border-white/12 bg-white/5 px-2.5 py-1.5 text-[11.5px]">
                      {attachment.kind === 'image' ? <ImageIcon className="h-3.5 w-3.5" /> : <FileText className="h-3.5 w-3.5" />}
                      <span className="max-w-[150px] truncate">{attachment.name}</span>
                      <button
                        onClick={() => setAttachments((current) => current.filter((entry) => entry.url !== attachment.url))}
                        className="text-white/40 hover:text-white"
                        title="Remove"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {/* Toolbar */}
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/8 pt-3">
                <div className="relative">
                  <button
                    onClick={() => setAttachOpen((open) => !open)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-2.5 py-1.5 text-[11.5px] text-white/65 transition-colors hover:border-white/25 hover:text-white"
                  >
                    <Paperclip className="h-3.5 w-3.5" />
                    Add media
                  </button>

                  {attachOpen && (
                    <>
                      <button className="fixed inset-0 z-10 cursor-default" onClick={() => setAttachOpen(false)} aria-label="Close the media menu" />
                      <div className="absolute bottom-11 left-0 z-20 w-[320px] rounded-xl border border-white/15 bg-[#141419] p-3 shadow-2xl">
                        <div className="flex gap-1.5">
                          <button
                            onClick={() => setAttachTab('library')}
                            className={clsx('flex-1 rounded-lg px-2 py-1.5 text-[11.5px] font-medium', attachTab === 'library' ? 'bg-white/10 text-white' : 'text-white/50 hover:text-white/80')}
                          >
                            <FolderOpen className="mr-1 inline h-3.5 w-3.5" />Library
                          </button>
                          <button
                            onClick={() => setAttachTab('url')}
                            className={clsx('flex-1 rounded-lg px-2 py-1.5 text-[11.5px] font-medium', attachTab === 'url' ? 'bg-white/10 text-white' : 'text-white/50 hover:text-white/80')}
                          >
                            <Link2 className="mr-1 inline h-3.5 w-3.5" />Address
                          </button>
                        </div>

                        {attachTab === 'library' ? (
                          <div className="mt-3 space-y-2">
                            <input
                              ref={fileInputRef}
                              type="file"
                              accept="image/*,video/*,application/pdf"
                              className="hidden"
                              onChange={(event) => {
                                const file = event.target.files?.[0]
                                if (file) void uploadFile(file)
                                event.target.value = ''
                              }}
                            />
                            <button
                              onClick={() => fileInputRef.current?.click()}
                              className="flex w-full items-center gap-2 rounded-lg border border-white/12 px-3 py-2.5 text-left text-[12px] text-white/70 transition-colors hover:border-white/25"
                            >
                              <Upload className="h-4 w-4" />
                              Upload from this computer
                            </button>

                            {files.length === 0 ? (
                              <p className="px-1 text-[11.5px] text-white/40">
                                No images in the library yet. Upload one to start.
                              </p>
                            ) : (
                              <div className="max-h-[220px] space-y-1.5 overflow-y-auto">
                                {files.map((file) => (
                                  <button
                                    key={file.id}
                                    onClick={() => addAttachment({ url: file.url, name: file.name, kind: 'image' })}
                                    className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[12px] text-white/70 transition-colors hover:bg-white/5"
                                  >
                                    <ImageIcon className="h-3.5 w-3.5 shrink-0 text-white/40" />
                                    <span className="min-w-0 flex-1 truncate">{file.name}</span>
                                    <Plus className="h-3.5 w-3.5 shrink-0 text-white/30" />
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="mt-3 space-y-2">
                            <input
                              type="url"
                              placeholder="https://…"
                              className="w-full rounded-lg border border-white/12 bg-black/30 px-3 py-2 text-[12px] outline-none focus:border-[#00d4aa]/50"
                              onKeyDown={(event) => {
                                if (event.key !== 'Enter') return
                                const value = (event.target as HTMLInputElement).value.trim()
                                if (!value) return
                                addAttachment({ url: value, name: value.split('/').pop() || 'media', kind: 'image' })
                                ;(event.target as HTMLInputElement).value = ''
                              }}
                            />
                            <p className="px-1 text-[11px] leading-4 text-white/35">
                              Paste the address of an image, a video or a document and press enter.
                            </p>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>

                {mode === 'post' && (
                  <>
                    <label className="inline-flex items-center gap-2 rounded-lg border border-white/12 px-2.5 py-1.5 text-[11.5px] text-white/65">
                      <input
                        type="checkbox"
                        checked={wrapText}
                        onChange={(event) => setWrapText(event.target.checked)}
                        className="h-3.5 w-3.5 accent-[#00d4aa]"
                      />
                      Text on the image
                    </label>

                    {wrapText && (
                      <select
                        value={wrapPosition}
                        onChange={(event) => setWrapPosition(event.target.value as 'top' | 'center' | 'bottom')}
                        className="rounded-lg border border-white/12 bg-black/30 px-2.5 py-1.5 text-[11.5px] text-white/70 outline-none"
                      >
                        <option value="top">Text at the top</option>
                        <option value="center">Text in the middle</option>
                        <option value="bottom">Text at the bottom</option>
                      </select>
                    )}
                  </>
                )}

                <input
                  type="text"
                  value={tone}
                  onChange={(event) => setTone(event.target.value)}
                  placeholder="Tone: professional, playful…"
                  className="min-w-[150px] flex-1 rounded-lg border border-white/12 bg-black/30 px-3 py-1.5 text-[11.5px] text-white/75 outline-none placeholder:text-white/30 focus:border-[#00d4aa]/50"
                />

                <button
                  onClick={() => void saveDraft()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-2.5 py-1.5 text-[11.5px] text-white/65 transition-colors hover:border-white/25 hover:text-white"
                >
                  <Save className="h-3.5 w-3.5" />Save draft
                </button>
              </div>
            </section>

            {/* Targets */}
            <section className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-wide text-white/40">Write for</span>
                <a href="/connections" className="text-[11.5px] text-[#5ee7c6] hover:underline">Manage connections</a>
              </div>

              {accounts.length > 0 && (
                <div className="mt-3">
                  <p className="text-[11px] text-white/30">Your accounts · these can be published</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {accounts.map((account) => {
                      const meta = PLATFORM_CATALOG.find((platform) => platform.id === account.provider)
                      const checked = selectedAccounts.includes(account.id)
                      return (
                        <label
                          key={account.id}
                          className={clsx(
                            'flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11.5px] transition-colors',
                            checked ? 'border-white/25 bg-white/5' : 'border-white/10 hover:border-white/20',
                          )}
                        >
                          <input type="checkbox" checked={checked} onChange={() => toggleAccount(account.id)} className="h-3.5 w-3.5 accent-[#00d4aa]" />
                          <span className="flex h-5 w-5 items-center justify-center rounded text-[9px] font-bold" style={{ background: meta?.accent ?? '#374151' }}>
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

              <div className="mt-3">
                <p className="text-[11px] text-white/30">Any platform · a draft you can copy</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {PLATFORM_CATALOG.slice(0, 22).map((platform) => {
                    const checked = selectedPlatforms.includes(platform.id)
                    const connected = connectedPlatforms.has(platform.id)
                    return (
                      <button
                        key={platform.id}
                        onClick={() => togglePlatform(platform.id)}
                        className={clsx(
                          'flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] transition-colors',
                          checked ? 'border-white/25 bg-white/5 text-white' : 'border-white/10 text-white/55 hover:border-white/20',
                        )}
                      >
                        <span className="flex h-4 w-4 items-center justify-center rounded text-[8px] font-bold" style={{ background: platform.accent }}>
                          {platform.mark}
                        </span>
                        {platform.name}
                        {connected && <Check className="h-3 w-3 text-[#5ee7c6]" />}
                      </button>
                    )
                  })}
                </div>
              </div>

              <button
                onClick={() => void generate()}
                disabled={generating || !prompt.trim()}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-[#00d4aa] px-4 py-3 text-[13px] font-semibold text-[#06231d] transition-colors hover:bg-[#5ee7c6] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
                {generating ? 'Writing…' : 'Generate'}
              </button>
            </section>
          </div>

          {/* Results */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-wide text-white/40">Generated content</span>
              {results.length > 0 && <span className="font-mono text-[11px] text-white/35">{results.length} posts</span>}
            </div>

            {generating && (
              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-[13px] text-white/50">
                <Loader2 className="h-4 w-4 animate-spin" /> The model is writing…
              </div>
            )}

            {!generating && results.length === 0 && (
              <div className="rounded-xl border border-dashed border-white/12 py-16 text-center">
                <Sparkles className="mx-auto h-9 w-9 text-white/10" />
                <p className="mt-3 text-sm text-white/40">Nothing written yet.</p>
                <p className="mt-1 text-[12px] text-white/30">Pick a template, describe the post and generate.</p>
              </div>
            )}

            {results.map((result, index) => {
              const meta = PLATFORM_CATALOG.find((platform) => platform.id === result.platform)
              const account = accounts.find((entry) => entry.provider === result.platform)
              const image = attachments.find((attachment) => attachment.kind === 'image')
              // When the words were drawn onto the picture, the picture is the
              // preview. Laying them over it again would show them twice.
              const composed = Boolean(result.image?.url)
              const wrap = mode === 'post' && wrapText && image && !composed
              const previewSrc =
                result.image?.url
                ?? (result.image?.data ? `data:${result.image.mimeType};base64,${result.image.data}` : undefined)
                ?? image?.url

              return (
                <motion.article
                  key={`${result.platform}-${index}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="overflow-hidden rounded-xl border border-white/10 bg-white/[0.03]"
                >
                  <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold" style={{ background: meta?.accent ?? '#374151' }}>
                        {meta?.mark ?? '•'}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium">{meta?.name ?? result.platform}</p>
                        <p className="truncate text-[11px] text-white/40">
                          {account?.accountHandle || account?.accountName || meta?.limits}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {result.published === 'PUBLISHED' && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[9px] font-medium uppercase tracking-wide text-emerald-300">
                          <Check className="h-3 w-3" />Published
                        </span>
                      )}
                      {result.content && (
                        <button
                          onClick={() => {
                            void navigator.clipboard.writeText(result.content ?? '')
                            toast.success('Copied.')
                          }}
                          title="Copy"
                          className="rounded-lg border border-white/10 p-1.5 text-white/50 transition-colors hover:bg-white/5 hover:text-white"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => void generate()}
                        title="Write it again"
                        className="rounded-lg border border-white/10 p-1.5 text-white/50 transition-colors hover:bg-white/5 hover:text-white"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3 p-4">
                    {result.error && (
                      <p className="flex items-start gap-2 text-[12px] text-red-300">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{result.error}
                      </p>
                    )}

                    {result.publishError && (
                      <p className="flex items-start gap-2 rounded-lg border border-red-400/20 bg-red-400/[0.06] p-2.5 text-[12px] text-red-200">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{result.publishError}
                      </p>
                    )}

                    {/* The image with the text on it */}
                    {mode === 'post' && previewSrc && (
                      <div className="relative overflow-hidden rounded-lg border border-white/10">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={previewSrc} alt="" className="max-h-[320px] w-full object-cover" />
                        {wrap && result.content && (
                          <div
                            className={clsx(
                              'absolute inset-0 flex flex-col p-5',
                              wrapPosition === 'top' && 'justify-start',
                              wrapPosition === 'center' && 'justify-center',
                              wrapPosition === 'bottom' && 'justify-end',
                            )}
                          >
                            <p className="whitespace-pre-wrap rounded-lg bg-black/55 px-3 py-2 text-[13px] leading-relaxed text-white backdrop-blur-sm">
                              {result.content}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {result.html ? (
                      <div>
                        <div className="mb-2 flex gap-1.5">
                          <button
                            onClick={() => setHtmlPreview(true)}
                            className={clsx('rounded-lg px-2.5 py-1 text-[11.5px] font-medium', htmlPreview ? 'bg-white/10 text-white' : 'text-white/50')}
                          >
                            Preview
                          </button>
                          <button
                            onClick={() => setHtmlPreview(false)}
                            className={clsx('rounded-lg px-2.5 py-1 text-[11.5px] font-medium', !htmlPreview ? 'bg-white/10 text-white' : 'text-white/50')}
                          >
                            Code
                          </button>
                        </div>
                        {htmlPreview ? (
                          <iframe
                            title="Post preview"
                            srcDoc={result.html}
                            sandbox=""
                            className="h-[320px] w-full rounded-lg border border-white/10 bg-white"
                          />
                        ) : (
                          <pre className="max-h-[320px] overflow-auto rounded-lg border border-white/10 bg-black/30 p-3 font-mono text-[11px] leading-5 text-white/70">
                            {result.html}
                          </pre>
                        )}
                      </div>
                    ) : result.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={result.image.url ?? `data:${result.image.mimeType};base64,${result.image.data}`}
                        alt=""
                        className="w-full rounded-lg border border-white/10"
                      />
                    ) : (
                      <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-white/85">{result.content}</p>
                    )}
                  </div>

                  {!result.error && (
                    <div className="flex items-center justify-end gap-2 border-t border-white/10 px-4 py-3">
                      {result.published === 'PUBLISHED' ? (
                        <span className="text-[11.5px] text-emerald-300/80">This post is live.</span>
                      ) : (
                        <button
                          onClick={() => void publishResult(index)}
                          disabled={publishing === result.platform || !account}
                          title={account ? 'Publish to this account' : 'No connected account for this platform'}
                          className="inline-flex items-center gap-2 rounded-lg bg-[#00d4aa]/12 px-3 py-1.5 text-[12px] font-medium text-[#75e7c6] transition-colors hover:bg-[#00d4aa]/22 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {publishing === result.platform ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                          Publish to {account?.accountHandle || meta?.name || result.platform}
                        </button>
                      )}
                    </div>
                  )}
                </motion.article>
              )
            })}
          </div>
        </div>
      </div>

      {/* Drafts */}
      <Dialog open={draftOpen} onClose={() => setDraftOpen(false)} title="Drafts" description="Posts that are not finished yet.">
        <div className="space-y-2 p-5">
          {drafts.length === 0 && <p className="text-[13px] text-white/45">No drafts yet.</p>}
          {drafts.map((draft) => (
            <div key={draft.id} className="flex items-center gap-3 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5">
              <button onClick={() => openDraft(draft)} className="min-w-0 flex-1 text-left">
                <p className="truncate text-[13px] font-medium">{draft.content || 'Empty draft'}</p>
                <p className="mt-0.5 text-[11px] text-white/35">
                  {draft.mode} · {new Date(draft.updatedAt).toLocaleString('en-US')}
                </p>
              </button>
              <button
                onClick={() => void removeDraft(draft)}
                title="Delete the draft"
                className="rounded-lg p-1.5 text-white/35 transition-colors hover:bg-red-400/10 hover:text-red-300"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </Dialog>
    </div>
  )
}
