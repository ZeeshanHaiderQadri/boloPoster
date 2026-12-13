'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clipboard,
  ExternalLink,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  Plug,
  Search,
  Settings2,
  ShieldCheck,
  Unlink2,
} from 'lucide-react'
import { toast } from 'sonner'
import clsx from 'clsx'
import { Dialog } from '@/components/ui/dialog'
import { PLATFORM_CATALOG, TIER_LABELS, type PlatformDefinition } from '@/lib/platform-catalog'

interface ConnectedAccount {
  id: string
  provider: string
  accountName: string | null
  accountHandle: string | null
  expiresAt: string | null
  createdAt: string
}

interface PlatformState {
  supported: boolean
  configured: boolean
  connectionType: 'oauth' | 'token' | 'catalog'
}

interface ProviderInfo {
  id: string
  name: string
  configured: boolean
  source: string | null
  consoleUrl: string
  guide: string
  scopes: string[]
  redirectUri: string | null
}

interface QuickField {
  key: string
  label: string
  placeholder: string
  required: boolean
  type?: string
  hint?: string
}

interface ConnectorDraft {
  clientId: string
  clientSecret: string
  values: Record<string, string>
}

const EMPTY_DRAFT: ConnectorDraft = { clientId: '', clientSecret: '', values: {} }

interface QuickConnector {
  platform: string
  name: string
  requirement: string
  guide: string
  steps?: string[]
  docs?: string
  fields: QuickField[]
}

interface AccountsResponse {
  accounts: ConnectedAccount[]
  platforms?: Record<string, PlatformState>
  providers?: ProviderInfo[]
}

async function readError(response: Response) {
  try {
    const data = await response.json()
    return data.error || 'The request could not be completed.'
  } catch {
    return 'The local server returned an unexpected response.'
  }
}

function formatExpiry(value: string | null) {
  if (!value) return 'no reported expiry'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'no reported expiry'
  return `expires ${new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(date)}`
}

export default function ConnectionsPage() {
  const [accounts, setAccounts] = useState<ConnectedAccount[]>([])
  const [platformStates, setPlatformStates] = useState<Record<string, PlatformState>>({})
  const [providers, setProviders] = useState<ProviderInfo[]>([])
  const [connectors, setConnectors] = useState<QuickConnector[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState<string>('connected')
  const [setupPlatform, setSetupPlatform] = useState<PlatformDefinition | null>(null)
  const [disconnectTarget, setDisconnectTarget] = useState<ConnectedAccount | null>(null)
  const [disconnecting, setDisconnecting] = useState(false)

  const [drafts, setDrafts] = useState<Record<string, ConnectorDraft>>({})
  const [setupError, setSetupError] = useState('')
  const [checks, setChecks] = useState<Record<string, { ok: boolean; reason: string }>>({})
  const [checking, setChecking] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [discoveredChats, setDiscoveredChats] = useState<{ id: string; name: string; username?: string; type: string }[]>([])
  const [discovering, setDiscovering] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [accountResponse, connectorResponse] = await Promise.all([
        fetch('/api/oauth/accounts', { cache: 'no-store' }),
        fetch('/api/connections', { cache: 'no-store' }),
      ])
      if (!accountResponse.ok) throw new Error(await readError(accountResponse))

      const data: AccountsResponse = await accountResponse.json()
      setAccounts(data.accounts || [])
      setPlatformStates(data.platforms || {})
      setProviders(data.providers || [])

      if (connectorResponse.ok) {
        const connectorData = await connectorResponse.json()
        setConnectors(connectorData.connectors || [])
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load connections.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('connected') === '1') {
      const platform = params.get('platform')
      const count = Number(params.get('count') || '0')
      const label = platform ? platform.charAt(0).toUpperCase() + platform.slice(1) : 'Account'
      toast.success(count > 1 ? `${count} ${label} accounts connected.` : `${label} connected successfully.`)
      window.history.replaceState({}, '', '/connections')
      void load()
    }
    const oauthError = params.get('error')
    if (oauthError) {
      const messages: Record<string, string> = {
        not_configured: 'This provider is not set up in this workspace yet.',
        invalid_state: 'The authorization session expired. Please try connecting again.',
        connection_failed: 'The provider could not complete the authorization. Check the credentials and callback URL.',
        access_denied: 'Authorization was cancelled. No account was connected.',
        unknown_platform: 'This platform does not have a connection adapter.',
        invalid_callback: 'The provider returned an incomplete authorization response.',
      }
      toast.error(messages[oauthError] || 'The connection could not be completed.')
      window.history.replaceState({}, '', '/connections')
    }
  }, [load])

  const accountsByPlatform = useMemo(() => accounts.reduce<Record<string, ConnectedAccount[]>>((result, account) => {
    ;(result[account.provider] ||= []).push(account)
    return result
  }, {}), [accounts])

  const visiblePlatforms = useMemo(() => {
    const term = search.trim().toLowerCase()
    return PLATFORM_CATALOG.filter((platform) => {
      if (!term) return true
      return platform.name.toLowerCase().includes(term) || platform.description.toLowerCase().includes(term)
    })
  }, [search])

  const connectedCount = Object.keys(accountsByPlatform).length

  const tabs = useMemo(() => {
    const entries: { id: string; label: string; platforms: PlatformDefinition[] }[] = [
      {
        id: 'connected',
        label: 'Connected',
        platforms: visiblePlatforms.filter((platform) => Boolean(accountsByPlatform[platform.id]?.length)),
      },
    ]
    for (const [tier, label] of Object.entries(TIER_LABELS)) {
      entries.push({
        id: `tier-${tier}`,
        label,
        platforms: visiblePlatforms.filter((platform) => platform.tier === Number(tier)),
      })
    }
    return entries
  }, [visiblePlatforms, accountsByPlatform])

  const activeTab = tabs.find((entry) => entry.id === tab) ?? tabs[0]
  const listedPlatforms = activeTab?.platforms ?? []

  const oauthProviderCount = providers.length
  const enabledProviderCount = providers.filter((provider) => provider.configured).length
  const tokenProviderCount = connectors.length

  function stateOf(platform: PlatformDefinition): PlatformState {
    return platformStates[platform.id] ?? { supported: false, configured: false, connectionType: 'catalog' }
  }

  function providerOf(platformId: string): ProviderInfo | undefined {
    return providers.find((provider) => provider.id === platformId)
  }

  function connectorOf(platformId: string): QuickConnector | undefined {
    return connectors.find((connector) => connector.platform === platformId)
  }

  /**
   * Starts the provider's own authorization page. The user signs in on the
   * provider's site and comes back, so no credentials are ever typed here.
   */
  function connect(platform: PlatformDefinition) {
    const state = stateOf(platform)
    if (state.connectionType === 'oauth' && state.configured) {
      window.location.assign(`/api/oauth/${platform.id}`)
      return
    }
    openSetup(platform)
  }

  function openSetup(platform: PlatformDefinition) {
    setSetupPlatform(platform)
    setSetupError('')
    // What was typed stays. A stray click outside the dialog must not throw
    // a token away.
  }

  function updateDraft(patch: Partial<ConnectorDraft>) {
    if (!setupPlatform) return
    setDrafts((current) => {
      const existing = current[setupPlatform.id] ?? EMPTY_DRAFT
      return { ...current, [setupPlatform.id]: { ...existing, ...patch } }
    })
  }

  function updateDraftValue(key: string, value: string) {
    if (!setupPlatform) return
    setDrafts((current) => {
      const existing = current[setupPlatform.id] ?? EMPTY_DRAFT
      return { ...current, [setupPlatform.id]: { ...existing, values: { ...existing.values, [key]: value } } }
    })
  }

  async function enableProvider() {
    if (!setupPlatform) return
    setSaving(true)
    try {
      const response = await fetch('/api/providers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: setupPlatform.id,
          clientId: draft.clientId.trim(),
          clientSecret: draft.clientSecret.trim(),
        }),
      })
      if (!response.ok) throw new Error(await readError(response))
      toast.success(`${setupPlatform.name} is ready. Connecting now opens the ${setupPlatform.name} sign in page.`)
      setSetupPlatform(null)
      await load()
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : 'The provider could not be enabled.'
      setSetupError(message)
      toast.error(message)
    } finally {
      setSaving(false)
    }
  }

  /** Asks the platform which chats the account can already reach. */
  async function discoverChats(quiet = false) {
    if (!setupPlatform) return
    const token = draft.values[connectorOf(setupPlatform.id)?.fields.find((field) => field.type === 'password')?.key ?? 'token'] ?? ''
    if (!token.trim()) {
      if (!quiet) setSetupError('Fill in the credential first, then look for the chats.')
      return
    }
    setDiscovering(true)
    try {
      const response = await fetch('/api/connections/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform: setupPlatform.id, token: token.trim() }),
      })
      if (!response.ok) throw new Error(await readError(response))
      const data = await response.json()
      if (data.chats?.length) {
        setDiscoveredChats(data.chats)
        setSetupError('')
      } else if (!discoveredChats.length && !quiet) {
        setSetupError('No chats yet. Open the bot in Telegram and send it any message, or post in a channel where it is an administrator, then try again.')
      }
    } catch (discoverError) {
      const message = discoverError instanceof Error ? discoverError.message : 'The chats could not be read.'
      setSetupError(message)
    } finally {
      setDiscovering(false)
    }
  }

  async function connectWithToken() {
    if (!setupPlatform) return
    const connector = connectorOf(setupPlatform.id)
    if (!connector) return

    setSaving(true)
    try {
      const response = await fetch('/api/connections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform: setupPlatform.id, values: draft.values }),
      })
      if (!response.ok) {
        const body = await response.json().catch(() => ({}))
        const error = new Error(body.error || 'The connection could not be completed.') as Error & { code?: string }
        error.code = body.code
        throw error
      }
      const data = await response.json()
      const count = data.count ?? data.connections?.length ?? 1
      toast.success(
        count > 1
          ? `${setupPlatform.name} connected. ${count} targets are ready to post to.`
          : `${setupPlatform.name} connected.`,
      )
      setDrafts((current) => {
        const next = { ...current }
        delete next[setupPlatform.id]
        return next
      })
      setSetupPlatform(null)
      await load()
    } catch (connectError) {
      const message = connectError instanceof Error ? connectError.message : 'The connection could not be completed.'
      setSetupError(message)
      toast.error(message)
      // The field held the bot itself. Empty it so the next attempt finds
      // the chats instead of failing on the same number again.
      const code = (connectError as { code?: string } | undefined)?.code
      if (code === 'bot_itself') updateDraftValue('chatId', '')
    } finally {
      setSaving(false)
    }
  }

  /** Asks the platform whether this account may post right now. */
  async function checkAccount(account: ConnectedAccount) {
    setChecking(account.id)
    try {
      const response = await fetch('/api/connections/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId: account.id }),
      })
      if (!response.ok) throw new Error(await readError(response))
      const result = await response.json()
      setChecks((current) => ({ ...current, [account.id]: { ok: result.ok, reason: result.reason } }))
      if (result.ok) toast.success(result.reason)
      else toast.error(result.reason)
    } catch (checkError) {
      const message = checkError instanceof Error ? checkError.message : 'The account could not be checked.'
      setChecks((current) => ({ ...current, [account.id]: { ok: false, reason: message } }))
      toast.error(message)
    } finally {
      setChecking(null)
    }
  }

  async function disconnect() {
    if (!disconnectTarget || disconnecting) return
    setDisconnecting(true)
    try {
      const response = await fetch(`/api/oauth/accounts?id=${encodeURIComponent(disconnectTarget.id)}`, { method: 'DELETE' })
      if (!response.ok) throw new Error(await readError(response))
      toast.success('Account disconnected from this workspace.')
      setDisconnectTarget(null)
      await load()
    } catch (disconnectError) {
      toast.error(disconnectError instanceof Error ? disconnectError.message : 'Could not disconnect this account.')
    } finally {
      setDisconnecting(false)
    }
  }

  async function copySetup() {
    if (!setupPlatform) return
    const callback = `${window.location.origin}/api/oauth/${setupPlatform.id}/callback`
    const text = [
      `${setupPlatform.name} OAuth setup`,
      '',
      'Add these values to .env.local:',
      ...setupPlatform.envVars.map((name) => `${name}=`),
      `APP_URL=${window.location.origin}`,
      '',
      `Authorized redirect URI: ${callback}`,
      '',
      'Restart the development server after saving .env.local.',
    ].join('\n')
    try {
      await navigator.clipboard.writeText(text)
      toast.success('Setup checklist copied.')
    } catch {
      toast.error('Clipboard access is unavailable in this browser.')
    }
  }

  const draft = setupPlatform ? drafts[setupPlatform.id] ?? EMPTY_DRAFT : EMPTY_DRAFT
  const setupState = setupPlatform ? stateOf(setupPlatform) : null
  const setupProvider = setupPlatform ? providerOf(setupPlatform.id) : undefined
  const setupConnector = setupPlatform ? connectorOf(setupPlatform.id) : undefined
  const setupMode = setupState?.connectionType === 'token'
    ? 'token'
    : setupState?.connectionType === 'oauth'
      ? 'oauth'
      : 'details'

  return (
    <div className="mx-auto max-w-6xl p-4 pt-8 md:p-6 md:pt-10 lg:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.025em]">Connections</h1>
          <p className="mt-1 max-w-2xl text-[13px] leading-5 text-white/50">
            Connect your accounts and publish from Bolo Poster. You sign in on the provider's own page, so your
            password never touches this app.
          </p>
        </div>
        <div className="flex items-center gap-4 text-[12px] text-white/45">
          <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-[#00d4aa]" />{connectedCount} connected</span>
          <span>{PLATFORM_CATALOG.length} platforms</span>
        </div>
      </div>

      <div className="mt-7 rounded-xl border border-[#00d4aa]/15 bg-[#00d4aa]/[0.04] p-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#5ee7c6]" />
          <div>
            <p className="text-[13px] font-medium text-white/85">Local-first account storage</p>
            <p className="mt-1 text-[12px] leading-5 text-white/45">Tokens are stored in your local SQLite database. They are never sent to a Bolo Poster cloud service. Keep your <code className="rounded bg-white/5 px-1 py-0.5 font-mono text-[11px]">.env.local</code> and <code className="rounded bg-white/5 px-1 py-0.5 font-mono text-[11px]">data/</code> directory private.</p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Platform categories">
        {tabs.map((entry) => (
          <button
            key={entry.id}
            role="tab"
            aria-selected={activeTab?.id === entry.id}
            onClick={() => setTab(entry.id)}
            className={clsx(
              'rounded-lg border px-3 py-1.5 text-[12px] font-medium transition-colors',
              activeTab?.id === entry.id
                ? 'border-[#00d4aa]/40 bg-[#00d4aa]/10 text-[#75e7c6]'
                : 'border-white/10 bg-white/[0.03] text-white/50 hover:border-white/20 hover:text-white/80',
            )}
          >
            {entry.label}
            <span className="ml-1.5 text-[10px] text-white/30">{entry.platforms.length}</span>
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <label className="relative flex min-h-10 flex-1 items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 focus-within:border-[#00d4aa]/60">
          <Search className="h-4 w-4 text-white/35" /><span className="sr-only">Search platforms</span>
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search platforms" className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-white/35" />
        </label>
      </div>

      <div className="mt-5 space-y-1 border-y border-white/10 py-3 text-[11px] text-white/40">
        <p>
          <strong className="font-medium text-white/75">{enabledProviderCount} of {oauthProviderCount}</strong> sign in providers are enabled for this workspace.
          The person who runs the workspace enables them once, then everyone connects with one click on the provider's own page.
        </p>
        <p>
          <strong className="font-medium text-white/75">{tokenProviderCount}</strong> platforms work with one credential instead: a bot token, an app password or an api key.
          One credential can open several channels at once.
        </p>
        <p>
          <strong className="font-medium text-white/75">{connectedCount}</strong> connected so far.
        </p>
      </div>

      {loading ? (
        <div className="mt-6 space-y-3">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-32 animate-pulse rounded-xl border border-white/10 bg-white/5" />)}</div>
      ) : error ? (
        <div className="mt-8 rounded-xl border border-red-400/20 bg-red-400/5 p-8 text-center"><p className="text-sm text-red-200">{error}</p><button type="button" onClick={() => void load()} className="mt-4 rounded-lg border border-white/15 px-4 py-2 text-[13px] hover:bg-white/10">Try again</button></div>
      ) : listedPlatforms.length === 0 ? (
        <div className="mt-8 rounded-xl border border-dashed border-white/15 py-14 text-center"><Search className="mx-auto h-8 w-8 text-white/20" /><p className="mt-3 text-sm text-white/50">Nothing in this category yet.</p><button type="button" onClick={() => setSearch('')} className="mt-4 text-[12px] text-[#5ee7c6] hover:underline">Clear the search</button></div>
      ) : (
        <div className="mt-7 space-y-3">
          {listedPlatforms.map((platform) => {
            const platformAccounts = accountsByPlatform[platform.id] || []
            const isConnected = platformAccounts.length > 0
            const state = stateOf(platform)
            const connector = connectorOf(platform.id)
            return (
              <article key={platform.id} className="rounded-xl border border-white/10 bg-white/[0.025] p-4 transition-colors hover:border-white/20 md:p-5">
                <div className="flex flex-col gap-4 md:flex-row md:items-start">
                  <div className="flex min-w-0 flex-1 items-start gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 text-[12px] font-bold text-white" style={{ backgroundColor: `${platform.accent}22`, borderColor: `${platform.accent}55` }} aria-hidden="true">{platform.mark}</div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-[14px] font-semibold">{platform.name}</h3>
                        {isConnected
                          ? <span className="inline-flex items-center gap-1 rounded-full border border-[#00d4aa]/25 bg-[#00d4aa]/10 px-2 py-0.5 text-[9px] font-medium uppercase tracking-wide text-[#75e7c9]"><CheckCircle2 className="h-3 w-3" />Connected</span>
                          : state.connectionType === 'oauth' && state.configured
                            ? <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[9px] uppercase tracking-wide text-white/35">Ready to connect</span>
                            : state.connectionType === 'token'
                              ? <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[9px] uppercase tracking-wide text-white/35">Connect with a token</span>
                              : state.connectionType === 'oauth'
                                ? <span className="rounded-full border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 text-[9px] uppercase tracking-wide text-amber-300/80">Not set up</span>
                                : <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[9px] uppercase tracking-wide text-white/35">Planned</span>}
                      </div>
                      <p className="mt-1 text-[12px] leading-5 text-white/45">{platform.description}</p>
                      <p className="mt-1 text-[10px] text-white/25">{platform.limits}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2 md:justify-end">
                    {isConnected ? (
                      <button type="button" onClick={() => connect(platform)} disabled={state.connectionType === 'catalog'} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-white/15 px-3 text-[12px] text-white/65 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"><Link2 className="h-3.5 w-3.5" />Connect another</button>
                    ) : state.connectionType === 'oauth' ? (
                      <button type="button" onClick={() => connect(platform)} className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-[#00d4aa] px-3.5 text-[12px] font-semibold text-[#06231d] hover:bg-[#5ee7c6]">
                        {state.configured ? <Link2 className="h-3.5 w-3.5" /> : <Settings2 className="h-3.5 w-3.5" />}
                        {state.configured ? 'Connect' : 'Set up'}
                      </button>
                    ) : state.connectionType === 'token' ? (
                      <button type="button" onClick={() => openSetup(platform)} className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-[#00d4aa] px-3.5 text-[12px] font-semibold text-[#06231d] hover:bg-[#5ee7c6]">
                        <KeyRound className="h-3.5 w-3.5" />Connect
                      </button>
                    ) : (
                      <button type="button" onClick={() => openSetup(platform)} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-white/10 px-3 text-[12px] text-white/45 hover:bg-white/10 hover:text-white"><Settings2 className="h-3.5 w-3.5" />Details</button>
                    )}
                  </div>
                </div>
                {platformAccounts.length > 0 && (
                  <div className="mt-4 space-y-2 border-t border-white/10 pt-3">
                    {platformAccounts.map((account) => (
                      <div key={account.id} className="flex flex-col gap-2 rounded-lg bg-black/15 px-3 py-2.5 sm:flex-row sm:items-center">
                        <Check className="h-3.5 w-3.5 shrink-0 text-[#5ee7c6]" />
                        <div className="min-w-0 flex-1"><p className="truncate text-[12px] font-medium text-white/80">{account.accountName || account.accountHandle || platform.name}</p><p className="mt-0.5 truncate text-[10px] text-white/35">{account.accountHandle ? `@${account.accountHandle.replace(/^@/, '')} · ` : ''}Token {formatExpiry(account.expiresAt)}</p>
                          {checks[account.id] && (
                            <p className={clsx('mt-1 text-[11px]', checks[account.id].ok ? 'text-emerald-300/80' : 'text-red-300/90')}>{checks[account.id].reason}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-2 self-start sm:self-auto">
                          <button
                            type="button"
                            onClick={() => void checkAccount(account)}
                            disabled={checking === account.id}
                            title="Check whether this account can post right now"
                            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] text-white/40 hover:bg-white/10 hover:text-white disabled:opacity-50"
                          >
                            {checking === account.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <ShieldCheck className="w-3 h-3" />}
                            Check
                          </button>
                          <button type="button" onClick={() => setDisconnectTarget(account)} className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] text-white/40 hover:bg-red-400/10 hover:text-red-300"><Unlink2 className="w-3 h-3" />Disconnect</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}

      {/* Setup dialog: enable a provider, connect with a token, or read the details */}
      <Dialog
        open={Boolean(setupPlatform)}
        onClose={() => setSetupPlatform(null)}
        title={setupPlatform ? `${setupPlatform.name} setup` : 'Platform setup'}
        description={setupPlatform?.description}
      >
        {setupPlatform && (
          <div className="space-y-5 p-5">
            {setupError && (
              <div className="flex items-start gap-2 rounded-xl border border-red-400/25 bg-red-400/[0.07] p-3">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
                <p className="text-[12px] leading-5 text-red-200">{setupError}</p>
              </div>
            )}
            {setupMode === 'token' && setupConnector && (
              <>
                <div className="rounded-xl border border-[#00d4aa]/20 bg-[#00d4aa]/[0.05] p-4">
                  <p className="text-[13px] font-medium text-white/85">{setupConnector.requirement}</p>
                  <p className="mt-1 text-[12px] leading-5 text-white/50">{setupConnector.guide}</p>
                  {(setupConnector.steps?.length ?? 0) > 0 && (
                    <ol className="mt-3 space-y-1.5">
                      {(setupConnector.steps ?? []).map((step, index) => (
                        <li key={step} className="flex gap-2 text-[12px] leading-5 text-white/60">
                          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white/10 text-[9px] font-bold text-white/70">{index + 1}</span>
                          {step}
                        </li>
                      ))}
                    </ol>
                  )}
                  {setupConnector.docs && (
                    <a href={setupConnector.docs} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-[12px] text-[#5ee7c6] hover:underline">
                      Where do I get this? <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>

                <div className="space-y-4">
                  {setupConnector.fields.map((field) => {
                    const isTheChannelField = field.key === 'chatId'
                    const input = (
                      <div key={field.key}>
                        <label className="text-[11px] font-medium uppercase tracking-wider text-white/35">{field.label}</label>
                        <input
                          type={field.type === 'password' ? 'password' : 'text'}
                          value={draft.values[field.key] ?? ''}
                          onChange={(event) => updateDraftValue(field.key, event.target.value)}
                          onBlur={isTheChannelField ? undefined : () => void discoverChats(true)}
                          placeholder={field.placeholder}
                          className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 p-3 text-[13px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa]"
                        />
                        {field.hint && (
                          <p className="mt-1 text-[11px] leading-5 text-white/30">
                            {field.hint}
                            {field.key === 'chatId' && (
                              <>
                                {' '}In a personal chat this number is your own Telegram id. You find it in the address
                                of your own profile in Telegram Web: web.telegram.org/a/#123456789
                              </>
                            )}
                          </p>
                        )}
                      </div>
                    )
                    if (!isTheChannelField) return input
                    return (
                      <details key={field.key} className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
                        <summary className="cursor-pointer text-[12px] text-white/55">{field.label}</summary>
                        <div className="mt-3">{input}</div>
                      </details>
                    )
                  })}
                </div>

                {setupPlatform.id === 'telegram' && (
                  <div>
                    <button
                      type="button"
                      onClick={() => void discoverChats()}
                      disabled={discovering}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#00d4aa]/15 border border-[#00d4aa]/30 px-3 py-1.5 text-[12px] font-medium text-[#75e7c6] hover:bg-[#00d4aa]/25 disabled:opacity-50"
                    >
                      {discovering ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                      Find my channels
                    </button>
                    {discoveredChats.length > 0 && (
                      <div className="mt-3 space-y-2">
                        <p className="text-[11px] text-white/35">
                          Pick the one the bot should post in. Nothing picked means every chat of the bot is connected.
                        </p>
                        {discoveredChats.map((chat) => (
                          <button
                            key={chat.id}
                            type="button"
                            onClick={() => updateDraftValue('chatId', chat.id)}
                            className={clsx(
                              'flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left text-[12px] transition-colors',
                              draft.values.chatId === chat.id ? 'border-[#00d4aa]/50 bg-[#00d4aa]/10' : 'border-white/10 bg-black/20 hover:border-white/20',
                            )}
                          >
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/5 text-[10px] font-bold text-white/70">
                              {chat.type === 'channel' ? 'CH' : chat.type === 'group' ? 'GR' : 'ME'}
                            </span>
                            <span className="min-w-0 flex-1 truncate font-medium">{chat.name}</span>
                            <span className="shrink-0 font-mono text-[10px] text-white/35">
                              {chat.type === 'private' ? `${chat.id} · your id` : chat.id}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <p className="text-[11px] leading-5 text-white/35">
                  Pick one chat to connect it, or leave it empty to connect every chat of this bot. This is{' '}
                  <strong className="font-medium text-white/55">your own credential</strong>. It is checked
                  with {setupConnector.name} and then stored in the database of this workspace. It never leaves this
                  device, and Bolo Poster never posts with an account of its own.
                </p>
              </>
            )}

            {setupMode === 'oauth' && (
              <>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <p className="text-[13px] font-medium text-white/85">Set {setupPlatform.name} up once</p>
                  <p className="mt-1 text-[12px] leading-5 text-white/50">
                    {setupProvider?.guide ?? 'Create an app with the provider and paste its client id and client secret below.'}
                  </p>
                  {setupProvider?.consoleUrl && (
                    <a href={setupProvider.consoleUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-[12px] text-[#5ee7c6] hover:underline">
                      Open the {setupPlatform.name} developer console <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>

                <div>
                  <label className="text-[11px] font-medium uppercase tracking-wider text-white/35">Client id</label>
                  <input
                    type="text"
                    value={draft.clientId}
                    onChange={(event) => updateDraft({ clientId: event.target.value })}
                    placeholder="the client id of your app"
                    className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 p-3 font-mono text-[12px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa]"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium uppercase tracking-wider text-white/35">Client secret</label>
                  <input
                    type="password"
                    value={draft.clientSecret}
                    onChange={(event) => updateDraft({ clientSecret: event.target.value })}
                    placeholder="the client secret of your app"
                    className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 p-3 font-mono text-[12px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa]"
                  />
                </div>

                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-white/35">Authorized redirect URI</p>
                  <code className="mt-2 block break-all rounded-lg border border-white/10 bg-black/20 p-3 font-mono text-[11px] leading-5 text-[#75e7c6]">
                    {typeof window !== 'undefined' ? `${window.location.origin}/api/oauth/${setupPlatform.id}/callback` : ''}
                  </code>
                  <p className="mt-1 text-[11px] text-white/30">Copy this into the app settings of the provider.</p>
                </div>

                <details className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <summary className="cursor-pointer text-[12px] font-medium text-white/70">Set it up in the environment instead</summary>
                  <p className="mt-2 text-[11px] leading-5 text-white/45">
                    Add {setupPlatform.envVars.join(', ')} to .env.local and restart the server. Use the button below to copy the values.
                  </p>
                </details>
              </>
            )}

            {setupMode === 'details' && (
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                <p className="text-[12px] leading-5 text-white/55">
                  {setupPlatform.name} is on the list of platforms to support, but the connector is not built yet, so
                  connecting it would be a dead end.
                </p>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 border-t border-white/10 pt-4">
              <button type="button" onClick={() => setSetupPlatform(null)} className="rounded-lg px-4 py-2 text-[13px] text-white/55 hover:bg-white/10">Close</button>
              {setupMode === 'token' && (
                <button
                  type="button"
                  onClick={() => void connectWithToken()}
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#00d4aa] px-4 py-2 text-[13px] font-semibold text-[#06231d] hover:bg-[#5ee7c6] disabled:opacity-50"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plug className="h-4 w-4" />}
                  Connect
                </button>
              )}
              {setupMode === 'oauth' && (
                <>
                  <button type="button" onClick={() => void copySetup()} className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-4 py-2 text-[13px] text-white/70 hover:bg-white/10">
                    <Clipboard className="h-3.5 w-3.5" />Copy for the environment
                  </button>
                  <button
                    type="button"
                    onClick={() => void enableProvider()}
                    disabled={saving || !draft.clientId.trim() || !draft.clientSecret.trim()}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#00d4aa] px-4 py-2 text-[13px] font-semibold text-[#06231d] hover:bg-[#5ee7c6] disabled:opacity-40"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    Enable
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </Dialog>

      <Dialog open={Boolean(disconnectTarget)} onClose={() => !disconnecting && setDisconnectTarget(null)} title="Disconnect this account?" description="Bolo Poster will remove the locally stored authorization. You can reconnect it later.">
        <div className="p-5">
          {disconnectTarget && <div className="flex items-center gap-3 rounded-lg bg-white/5 p-3"><Lock className="h-4 w-4 text-white/40" /><div className="min-w-0"><p className="truncate text-[13px] font-medium">{disconnectTarget.accountName || disconnectTarget.accountHandle || disconnectTarget.provider}</p><p className="mt-0.5 text-[10px] text-white/35">Only the local token will be removed.</p></div></div>}
          <div className="mt-5 flex justify-end gap-2"><button type="button" disabled={disconnecting} onClick={() => setDisconnectTarget(null)} className="rounded-lg px-4 py-2 text-[13px] text-white/55 hover:bg-white/10">Keep connected</button><button type="button" disabled={disconnecting} onClick={() => void disconnect()} className="inline-flex items-center gap-2 rounded-lg bg-red-400 px-4 py-2 text-[13px] font-semibold text-[#2b0909] hover:bg-red-300 disabled:opacity-50">{disconnecting && <Loader2 className="w-4 h-4 animate-spin" />}Disconnect</button></div>
        </div>
      </Dialog>
    </div>
  )
}
