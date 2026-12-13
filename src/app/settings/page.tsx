'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  Bell,
  Check,
  Key,
  Loader2,
  Palette,
  Plug,
  Plus,
  Save,
  Shield,
  Trash2,
  User,
  Webhook,
} from 'lucide-react'
import clsx from 'clsx'
import { toast } from 'sonner'

interface AiSettings {
  defaultModel: string
  ollamaBaseUrl: string
}

interface LocalSettings {
  displayName: string
  email: string
  timezone: string
  theme: 'light' | 'dark' | 'green' | 'yellow' | 'blue'
  density: 'comfortable' | 'compact' | 'spacious'
  animation: 'full' | 'reduced' | 'none'
  notifications: { email: boolean; browser: boolean; digest: boolean }
  workspace: { teamCollaboration: boolean; approvalWorkflow: boolean; aiContentReview: boolean }
  ai: AiSettings
  webhookUrl: string | null
  appUrl?: string
  storage?: { type: string; directory: string; maxUploadBytes: number }
}

interface SettingsResponse {
  settings: LocalSettings
  integrations: { ollama: boolean; openai: boolean; anthropic: boolean; google: boolean }
  appUrl: string
  storage: { type: string; directory: string; maxUploadBytes: number }
}

interface AiEndpoint {
  id: string
  name: string
  baseUrl: string
  hasKey: boolean
  models: string[]
  enabled: boolean
}

const THEMES = [
  { id: 'light', name: 'Light', preview: 'bg-[#f5f5f7]' },
  { id: 'dark', name: 'Dark', preview: 'bg-[#141419]' },
  { id: 'green', name: 'Forest', preview: 'bg-[#064e3b]' },
  { id: 'yellow', name: 'Amber', preview: 'bg-[#78350f]' },
  { id: 'blue', name: 'Ocean', preview: 'bg-[#1e3a5f]' },
] as const

const AI_PROVIDERS = [
  { id: 'openai', name: 'OpenAI', description: 'GPT-4o, GPT-image-1', env: 'OPENAI_API_KEY' },
  { id: 'anthropic', name: 'Anthropic', description: 'Claude', env: 'ANTHROPIC_API_KEY' },
  { id: 'google', name: 'Google AI', description: 'Gemini, Imagen', env: 'GOOGLE_GENERATIVE_AI_API_KEY' },
  { id: 'ollama', name: 'Ollama', description: 'Models on this machine', env: 'OLLAMA_BASE_URL' },
] as const

const TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Karachi',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
]

async function readError(response: Response) {
  try {
    const data = await response.json()
    return data.error || 'The request could not be completed.'
  } catch {
    return 'The local server returned an unexpected response.'
  }
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<LocalSettings | null>(null)
  const [integrations, setIntegrations] = useState<SettingsResponse['integrations'] | null>(null)
  const [endpoints, setEndpoints] = useState<AiEndpoint[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<'general' | 'appearance' | 'integrations' | 'notifications' | 'advanced'>('general')

  const [endpointName, setEndpointName] = useState('')
  const [endpointUrl, setEndpointUrl] = useState('')
  const [endpointKey, setEndpointKey] = useState('')
  const [addingEndpoint, setAddingEndpoint] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [settingsResponse, endpointResponse] = await Promise.all([
        fetch('/api/settings', { cache: 'no-store' }),
        fetch('/api/ai/endpoints', { cache: 'no-store' }),
      ])
      if (!settingsResponse.ok) throw new Error(await readError(settingsResponse))

      const data: SettingsResponse = await settingsResponse.json()
      setSettings({ ...data.settings, appUrl: data.appUrl, storage: data.storage })
      setIntegrations(data.integrations)

      if (endpointResponse.ok) {
        const endpointData = await endpointResponse.json()
        setEndpoints(endpointData.endpoints || [])
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load the settings.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  function update<K extends keyof LocalSettings>(key: K, value: LocalSettings[K]) {
    setSettings((current) => (current ? { ...current, [key]: value } : current))
  }

  function updateTheme(theme: LocalSettings['theme']) {
    update('theme', theme)
    window.localStorage.setItem('bolo-poster-theme', theme)
  }

  async function save() {
    if (!settings) return
    setSaving(true)
    try {
      const response = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: settings.displayName,
          email: settings.email,
          timezone: settings.timezone,
          theme: settings.theme,
          density: settings.density,
          animation: settings.animation,
          notifications: settings.notifications,
          workspace: settings.workspace,
          ai: settings.ai,
          webhookUrl: settings.webhookUrl,
        }),
      })
      if (!response.ok) throw new Error(await readError(response))
      const data: SettingsResponse = await response.json()
      setSettings({ ...data.settings, appUrl: data.appUrl, storage: data.storage })
      setIntegrations(data.integrations)
      toast.success('Settings saved.')
    } catch (saveError) {
      toast.error(saveError instanceof Error ? saveError.message : 'The settings could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  async function addEndpoint() {
    if (!endpointName.trim() || !endpointUrl.trim()) {
      toast.error('Give the endpoint a name and its address.')
      return
    }
    setAddingEndpoint(true)
    try {
      const response = await fetch('/api/ai/endpoints', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: endpointName.trim(),
          baseUrl: endpointUrl.trim(),
          apiKey: endpointKey.trim() || undefined,
        }),
      })
      if (!response.ok) throw new Error(await readError(response))
      const data = await response.json()
      setEndpoints((current) => [
        ...current.filter((endpoint) => endpoint.id !== data.endpoint.id),
        data.endpoint,
      ])
      setEndpointName('')
      setEndpointUrl('')
      setEndpointKey('')
      toast.success(`${data.endpoint.name} connected with ${data.endpoint.models.length} model(s).`)
    } catch (addError) {
      toast.error(addError instanceof Error ? addError.message : 'The endpoint could not be connected.')
    } finally {
      setAddingEndpoint(false)
    }
  }

  async function removeEndpoint(endpoint: AiEndpoint) {
    try {
      const response = await fetch('/api/ai/endpoints', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: endpoint.id }),
      })
      if (!response.ok) throw new Error(await readError(response))
      setEndpoints((current) => current.filter((entry) => entry.id !== endpoint.id))
      toast.success(`${endpoint.name} removed.`)
    } catch (removeError) {
      toast.error(removeError instanceof Error ? removeError.message : 'The endpoint could not be removed.')
    }
  }

  const tabs = [
    { id: 'general', label: 'General', icon: User },
    { id: 'appearance', label: 'Appearance', icon: Palette },
    { id: 'integrations', label: 'Integrations', icon: Key },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'advanced', label: 'Advanced', icon: Shield },
  ] as const

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl p-4 md:p-6">
        <div className="h-10 w-48 animate-pulse rounded-lg bg-white/5" />
        <div className="mt-6 h-96 animate-pulse rounded-xl bg-white/5" />
      </div>
    )
  }

  if (error || !settings) {
    return (
      <div className="mx-auto max-w-4xl p-4 md:p-6">
        <div className="rounded-xl border border-red-400/20 bg-red-400/5 p-6 text-[13px] text-red-200">
          <p className="flex items-center gap-2"><AlertCircle className="w-4 h-4" />{error || 'The settings could not be loaded.'}</p>
          <button onClick={() => void load()} className="mt-4 rounded-lg border border-white/15 px-3 py-1.5 text-[12px] hover:bg-white/10">Try again</button>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight">Settings</h1>
          <p className="text-[13px] text-white/40 mt-0.5">Manage your account, preferences, and integrations.</p>
        </div>
        <button
          onClick={() => void save()}
          disabled={saving}
          className="flex items-center gap-2 rounded-lg bg-[#00d4aa] px-4 py-2 text-[12.5px] font-semibold text-[#06231d] hover:bg-[#5ee7c6] disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </div>

      <div className="mt-6 flex flex-wrap gap-1 rounded-lg border border-white/10 bg-white/[0.03] p-1" role="tablist">
        {tabs.map((entry) => (
          <button
            key={entry.id}
            role="tab"
            aria-selected={tab === entry.id}
            onClick={() => setTab(entry.id)}
            className={clsx(
              'flex items-center gap-2 rounded-md px-3 py-2 text-[13px] font-medium transition-colors',
              tab === entry.id ? 'bg-white/10 text-white' : 'text-white/50 hover:text-white/80',
            )}
          >
            <entry.icon className="w-4 h-4" /> {entry.label}
          </button>
        ))}
      </div>

      <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.03] p-6">
        {/* General */}
        {tab === 'general' && (
          <div className="space-y-8">
            <section>
              <h2 className="mb-4 font-mono text-[11px] uppercase tracking-wide text-white/40">Profile</h2>
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block font-mono text-[11px] uppercase tracking-wide text-white/40">Display name</label>
                  <input
                    type="text"
                    value={settings.displayName}
                    onChange={(event) => update('displayName', event.target.value)}
                    className="w-full rounded-lg border border-white/10 bg-white/5 p-3 text-[13px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[11px] uppercase tracking-wide text-white/40">Email</label>
                  <input
                    type="email"
                    value={settings.email}
                    onChange={(event) => update('email', event.target.value)}
                    className="w-full rounded-lg border border-white/10 bg-white/5 p-3 text-[13px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa]"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="mb-1 block font-mono text-[11px] uppercase tracking-wide text-white/40">Timezone</label>
                  <select
                    value={settings.timezone}
                    onChange={(event) => update('timezone', event.target.value)}
                    className="w-full rounded-lg border border-white/10 bg-white/5 p-3 text-[13px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa]"
                  >
                    {TIMEZONES.map((zone) => <option key={zone} value={zone}>{zone}</option>)}
                  </select>
                </div>
              </div>
            </section>

            <section>
              <h2 className="mb-4 font-mono text-[11px] uppercase tracking-wide text-white/40">Workspace</h2>
              <div className="space-y-3">
                {([
                  ['teamCollaboration', 'Team collaboration', 'Allow team members to access and edit content'],
                  ['approvalWorkflow', 'Approval workflow', 'Require approval before a scheduled post goes out'],
                  ['aiContentReview', 'AI content review', 'Check the generated posts before they are published'],
                ] as const).map(([key, title, description]) => (
                  <label key={key} className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border border-white/10 bg-white/[0.03] p-4">
                    <div>
                      <p className="font-medium">{title}</p>
                      <p className="text-[12px] text-white/40">{description}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.workspace[key]}
                      onChange={(event) => update('workspace', { ...settings.workspace, [key]: event.target.checked })}
                      className="h-5 w-5 shrink-0 accent-[#00d4aa]"
                    />
                  </label>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* Appearance */}
        {tab === 'appearance' && (
          <div className="space-y-8">
            <section>
              <h2 className="mb-4 font-mono text-[11px] uppercase tracking-wide text-white/40">Theme</h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {THEMES.map((theme) => (
                  <button
                    key={theme.id}
                    onClick={() => updateTheme(theme.id)}
                    className={clsx(
                      'rounded-lg border p-3 text-left transition-colors',
                      settings.theme === theme.id ? 'border-[#00d4aa]/50 bg-[#00d4aa]/10' : 'border-white/10 bg-white/[0.03] hover:border-white/20',
                    )}
                  >
                    <span className={clsx('block h-12 w-full rounded-md border border-white/10', theme.preview)} />
                    <span className="mt-2 flex items-center gap-1 text-[12px] font-medium">
                      {settings.theme === theme.id && <Check className="h-3 w-3 text-[#5ee7c6]" />}
                      {theme.name}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            <section className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block font-mono text-[11px] uppercase tracking-wide text-white/40">Density</label>
                <select
                  value={settings.density}
                  onChange={(event) => update('density', event.target.value as LocalSettings['density'])}
                  className="w-full rounded-lg border border-white/10 bg-white/5 p-3 text-[13px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa]"
                >
                  <option value="comfortable">Comfortable</option>
                  <option value="compact">Compact</option>
                  <option value="spacious">Spacious</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-mono text-[11px] uppercase tracking-wide text-white/40">Animation</label>
                <select
                  value={settings.animation}
                  onChange={(event) => update('animation', event.target.value as LocalSettings['animation'])}
                  className="w-full rounded-lg border border-white/10 bg-white/5 p-3 text-[13px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa]"
                >
                  <option value="full">Full</option>
                  <option value="reduced">Reduced</option>
                  <option value="none">None</option>
                </select>
              </div>
            </section>
          </div>
        )}

        {/* Integrations */}
        {tab === 'integrations' && (
          <div className="space-y-8">
            <section>
              <h2 className="mb-1 font-mono text-[11px] uppercase tracking-wide text-white/40">AI providers</h2>
              <p className="mb-4 text-[12px] text-white/40">The studio writes with the models that are reachable from here.</p>
              <div className="space-y-3">
                {AI_PROVIDERS.map((provider) => {
                  const connected = integrations?.[provider.id] ?? false
                  return (
                    <div key={provider.id} className="flex flex-wrap items-center gap-4 rounded-lg border border-white/10 bg-white/[0.03] p-4">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{provider.name}</p>
                        <p className="text-[12px] text-white/40">{provider.description}</p>
                        {!connected && provider.id !== 'ollama' && (
                          <p className="mt-1 font-mono text-[11px] text-white/25">{provider.env} is not set in the environment</p>
                        )}
                      </div>
                      <span
                        className={clsx(
                          'shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-medium uppercase tracking-wide',
                          connected ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300' : 'border-white/10 bg-white/5 text-white/35',
                        )}
                      >
                        {connected ? 'Connected' : 'Not set'}
                      </span>
                    </div>
                  )
                })}
              </div>

              <div className="mt-4">
                <label className="mb-1 block font-mono text-[11px] uppercase tracking-wide text-white/40">Ollama address</label>
                <input
                  type="text"
                  value={settings.ai?.ollamaBaseUrl ?? ''}
                  onChange={(event) => update('ai', { ...settings.ai, ollamaBaseUrl: event.target.value })}
                  placeholder="http://127.0.0.1:11434"
                  className="w-full rounded-lg border border-white/10 bg-white/5 p-3 font-mono text-[12px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa]"
                />
                <p className="mt-1 text-[11px] text-white/30">Where the local Ollama server is listening on this machine.</p>
              </div>
            </section>

            <section>
              <h2 className="mb-1 font-mono text-[11px] uppercase tracking-wide text-white/40">OpenAI compatible endpoints</h2>
              <p className="mb-4 text-[12px] text-white/40">
                Any service that speaks the OpenAI API works here: LM Studio, vLLM, OpenRouter, Groq, Together, or a
                gateway of your own. The models are read from the endpoint when it is connected.
              </p>

              {endpoints.length > 0 && (
                <div className="mb-4 space-y-3">
                  {endpoints.map((endpoint) => (
                    <div key={endpoint.id} className="flex flex-wrap items-center gap-4 rounded-lg border border-white/10 bg-white/[0.03] p-4">
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-2 font-medium">
                          <Plug className="h-3.5 w-3.5 text-[#5ee7c6]" /> {endpoint.name}
                        </p>
                        <p className="truncate font-mono text-[11px] text-white/40">{endpoint.baseUrl}</p>
                        <p className="mt-1 text-[11px] text-white/35">
                          {endpoint.models.length ? endpoint.models.join(', ') : 'No models reported'}
                          {endpoint.hasKey ? ' · key stored' : ''}
                        </p>
                      </div>
                      <button
                        onClick={() => void removeEndpoint(endpoint)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-[12px] text-white/60 hover:bg-red-400/10 hover:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-mono text-[11px] uppercase tracking-wide text-white/40">Name</label>
                    <input
                      type="text"
                      value={endpointName}
                      onChange={(event) => setEndpointName(event.target.value)}
                      placeholder="My local models"
                      className="w-full rounded-lg border border-white/10 bg-black/20 p-3 text-[13px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-mono text-[11px] uppercase tracking-wide text-white/40">Base url</label>
                    <input
                      type="text"
                      value={endpointUrl}
                      onChange={(event) => setEndpointUrl(event.target.value)}
                      placeholder="http://localhost:1234/v1"
                      className="w-full rounded-lg border border-white/10 bg-black/20 p-3 font-mono text-[12px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa]"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="mb-1 block font-mono text-[11px] uppercase tracking-wide text-white/40">Api key (optional)</label>
                    <input
                      type="password"
                      value={endpointKey}
                      onChange={(event) => setEndpointKey(event.target.value)}
                      placeholder="leave empty when the endpoint needs no key"
                      className="w-full rounded-lg border border-white/10 bg-black/20 p-3 font-mono text-[12px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa]"
                    />
                  </div>
                </div>
                <button
                  onClick={() => void addEndpoint()}
                  disabled={addingEndpoint}
                  className="mt-3 inline-flex items-center gap-2 rounded-lg bg-[#00d4aa] px-3.5 py-2 text-[12px] font-semibold text-[#06231d] hover:bg-[#5ee7c6] disabled:opacity-50"
                >
                  {addingEndpoint ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  Connect endpoint
                </button>
              </div>
            </section>

            <section>
              <h2 className="mb-1 font-mono text-[11px] uppercase tracking-wide text-white/40">Social platforms</h2>
              <p className="text-[12px] text-white/40">
                Manage connected social accounts in the{' '}
                <a href="/connections" className="text-[#5ee7c6] hover:underline">Connections</a> page.
              </p>
            </section>
          </div>
        )}

        {/* Notifications */}
        {tab === 'notifications' && (
          <section>
            <h2 className="mb-4 font-mono text-[11px] uppercase tracking-wide text-white/40">Notifications</h2>
            <div className="space-y-3">
              {([
                ['email', 'Email', 'A message for every published post'],
                ['browser', 'In the browser', 'A note in the app when something goes out'],
                ['digest', 'Daily digest', 'A summary of what was published'],
              ] as const).map(([key, title, description]) => (
                <label key={key} className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border border-white/10 bg-white/[0.03] p-4">
                  <div>
                    <p className="font-medium">{title}</p>
                    <p className="text-[12px] text-white/40">{description}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.notifications[key]}
                    onChange={(event) => update('notifications', { ...settings.notifications, [key]: event.target.checked })}
                    className="h-5 w-5 shrink-0 accent-[#00d4aa]"
                  />
                </label>
              ))}
            </div>
          </section>
        )}

        {/* Advanced */}
        {tab === 'advanced' && (
          <div className="space-y-8">
            <section>
              <h2 className="mb-1 font-mono text-[11px] uppercase tracking-wide text-white/40">Webhook</h2>
              <p className="mb-4 text-[12px] text-white/40">An address that receives a JSON event when a post is published or fails.</p>
              <div className="flex items-center gap-2">
                <Webhook className="h-4 w-4 shrink-0 text-white/35" />
                <input
                  type="url"
                  value={settings.webhookUrl ?? ''}
                  onChange={(event) => update('webhookUrl', event.target.value.trim() || null)}
                  placeholder="https://your-app.com/webhook/bolo"
                  className="w-full rounded-lg border border-white/10 bg-white/5 p-3 text-[13px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa]"
                />
              </div>
            </section>

            <section>
              <h2 className="mb-4 font-mono text-[11px] uppercase tracking-wide text-white/40">This workspace</h2>
              <div className="space-y-2 rounded-lg border border-white/10 bg-white/[0.03] p-4 font-mono text-[12px] text-white/50">
                <p>App url: <span className="text-white/75">{settings.appUrl ?? ''}</span></p>
                <p>Files: <span className="text-white/75">{settings.storage?.directory ?? 'data/uploads'}</span></p>
                <p>Storage: <span className="text-white/75">{settings.storage?.type ?? 'local'}</span></p>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  )
}
