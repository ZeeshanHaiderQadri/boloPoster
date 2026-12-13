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
  Search,
  Settings2,
  ShieldCheck,
  Unlink2,
} from 'lucide-react'
import { toast } from 'sonner'
import clsx from 'clsx'
import { Dialog } from '@/components/ui/dialog'
import { OAUTH_PLATFORM_IDS, PLATFORM_CATALOG, TIER_LABELS, type PlatformDefinition } from '@/lib/platform-catalog'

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
  connectionType?: string
}

interface AccountsResponse {
  accounts: ConnectedAccount[]
  configured?: string[]
  platforms?: Record<string, PlatformState>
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
  const [configured, setConfigured] = useState<Set<string>>(new Set())
  const [platformStates, setPlatformStates] = useState<Record<string, PlatformState>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState<string>('connected')
  const [setupPlatform, setSetupPlatform] = useState<PlatformDefinition | null>(null)
  const [disconnectTarget, setDisconnectTarget] = useState<ConnectedAccount | null>(null)
  const [disconnecting, setDisconnecting] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/oauth/accounts', { cache: 'no-store' })
      if (!response.ok) throw new Error(await readError(response))
      const data: AccountsResponse = await response.json()
      setAccounts(data.accounts || [])
      setPlatformStates(data.platforms || {})
      const configuredList = data.configured
        ?? Object.entries(data.platforms || {})
          .filter(([, value]) => value?.configured)
          .map(([key]) => key)
      setConfigured(new Set(configuredList))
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
        not_configured: 'This provider is not enabled in this workspace yet.',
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
  const readyCount = OAUTH_PLATFORM_IDS.size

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

  function isSupported(platform: PlatformDefinition) {
    return platformStates[platform.id]?.supported ?? OAUTH_PLATFORM_IDS.has(platform.id)
  }

  function isConfigured(platform: PlatformDefinition) {
    return platformStates[platform.id]?.configured ?? configured.has(platform.id)
  }

  /**
   * Starts the provider's own authorization page. The user signs in on the
   * provider's site and comes back, so no credentials are ever typed here.
   */
  function connect(platform: PlatformDefinition) {
    if (!isSupported(platform)) {
      setSetupPlatform(platform)
      return
    }
    if (!isConfigured(platform)) {
      setSetupPlatform(platform)
      return
    }
    window.location.assign(`/api/oauth/${platform.id}`)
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

      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-white/10 py-3 text-[11px] text-white/40">
        <span><strong className="font-medium text-white/75">{readyCount}</strong> adapters</span>
        <span><strong className="font-medium text-white/75">{configured.size}</strong> enabled</span>
        <span><strong className="font-medium text-white/75">{PLATFORM_CATALOG.length - readyCount}</strong> planned</span>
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
            const supported = isSupported(platform)
            const isConfiguredNow = isConfigured(platform)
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
                          : supported && isConfiguredNow
                            ? <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[9px] uppercase tracking-wide text-white/35">Ready to connect</span>
                            : supported
                              ? <span className="rounded-full border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 text-[9px] uppercase tracking-wide text-amber-300/80">Not enabled</span>
                              : <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[9px] uppercase tracking-wide text-white/35">Planned</span>}
                      </div>
                      <p className="mt-1 text-[12px] leading-5 text-white/45">{platform.description}</p>
                      <p className="mt-1 text-[10px] text-white/25">{platform.limits}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2 md:justify-end">
                    {isConnected ? (
                      <button type="button" onClick={() => connect(platform)} disabled={!supported || !isConfiguredNow} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-white/15 px-3 text-[12px] text-white/65 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"><Link2 className="h-3.5 w-3.5" />Connect another</button>
                    ) : supported ? (
                      <button type="button" onClick={() => connect(platform)} className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-[#00d4aa] px-3.5 text-[12px] font-semibold text-[#06231d] hover:bg-[#5ee7c6]">
                        <Link2 className="h-3.5 w-3.5" />Connect
                      </button>
                    ) : (
                      <button type="button" onClick={() => setSetupPlatform(platform)} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-white/10 px-3 text-[12px] text-white/45 hover:bg-white/10 hover:text-white"><Settings2 className="h-3.5 w-3.5" />Details</button>
                    )}
                  </div>
                </div>
                {platformAccounts.length > 0 && (
                  <div className="mt-4 space-y-2 border-t border-white/10 pt-3">
                    {platformAccounts.map((account) => (
                      <div key={account.id} className="flex flex-col gap-2 rounded-lg bg-black/15 px-3 py-2.5 sm:flex-row sm:items-center">
                        <Check className="h-3.5 w-3.5 shrink-0 text-[#5ee7c6]" />
                        <div className="min-w-0 flex-1"><p className="truncate text-[12px] font-medium text-white/80">{account.accountName || account.accountHandle || platform.name}</p><p className="mt-0.5 truncate text-[10px] text-white/35">{account.accountHandle ? `@${account.accountHandle.replace(/^@/, '')} · ` : ''}Token {formatExpiry(account.expiresAt)}</p></div>
                        <button type="button" onClick={() => setDisconnectTarget(account)} className="inline-flex items-center gap-1.5 self-start rounded-md px-2 py-1.5 text-[11px] text-white/40 hover:bg-red-400/10 hover:text-red-300 sm:self-auto"><Unlink2 className="w-3 h-3" />Disconnect</button>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}

      <Dialog
        open={Boolean(setupPlatform)}
        onClose={() => setSetupPlatform(null)}
        title={setupPlatform ? `${setupPlatform.name} setup` : 'Platform setup'}
        description={setupPlatform?.description}
      >
        {setupPlatform && (
          <div className="space-y-5 p-5">
            {isSupported(setupPlatform) ? (
              <>
                <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.06] p-4">
                  <p className="text-[13px] font-medium text-white/85">{setupPlatform.name} is not enabled in this workspace yet</p>
                  <p className="mt-1 text-[12px] leading-5 text-white/50">
                    The person who runs this Bolo Poster workspace enables it once. After that, connecting takes one
                    click and opens the {setupPlatform.name} sign in page — no developer account, no keys, no passwords.
                  </p>
                </div>
                <details className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <summary className="cursor-pointer text-[12px] font-medium text-white/70">Setup for the workspace owner</summary>
                  <div className="mt-3 space-y-3">
                    <p className="text-[12px] leading-5 text-white/50">Add these values to the environment of the workspace:</p>
                    <div className="space-y-1.5">
                      {setupPlatform.envVars.map((name) => (
                        <div key={name} className="flex items-center justify-between gap-3 rounded-lg bg-black/20 px-3 py-2">
                          <code className="text-[11px] text-white/70">{name}</code>
                          <span className="text-[10px] text-white/25">required</span>
                        </div>
                      ))}
                    </div>
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wider text-white/35">Authorized redirect URI</p>
                      <code className="mt-2 block break-all rounded-lg border border-white/10 bg-black/20 p-3 font-mono text-[11px] leading-5 text-[#75e7c6]">
                        {typeof window !== 'undefined' ? `${window.location.origin}/api/oauth/${setupPlatform.id}/callback` : ''}
                      </code>
                    </div>
                    <div className="flex items-start gap-2 text-[11px] leading-5 text-white/40">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />Some providers require app review or a business account before publishing permissions are granted.
                    </div>
                  </div>
                </details>
              </>
            ) : (
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                <p className="text-[12px] leading-5 text-white/55">
                  {setupPlatform.name} is on the list of platforms to support, but the connector is not built yet, so
                  connecting it would be a dead end.
                </p>
              </div>
            )}

            <div className="flex justify-end gap-2 border-t border-white/10 pt-4">
              <button type="button" onClick={() => setSetupPlatform(null)} className="rounded-lg px-4 py-2 text-[13px] text-white/55 hover:bg-white/10">Close</button>
              {isSupported(setupPlatform) && (
                <button type="button" onClick={() => void copySetup()} className="inline-flex items-center gap-2 rounded-lg bg-[#00d4aa] px-4 py-2 text-[13px] font-semibold text-[#06231d] hover:bg-[#5ee7c6]"><Clipboard className="h-3.5 w-3.5" />Copy checklist</button>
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
