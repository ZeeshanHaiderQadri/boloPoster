'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Bot, Check, CheckCircle2, KeyRound, Loader2, Plug, Terminal, Unplug, Wand2, AlertCircle } from 'lucide-react'
import clsx from 'clsx'
import { toast } from 'sonner'
import { Dialog } from '@/components/ui/dialog'

interface AgentStatus {
  agentId: string
  name: string
  kind: string
  requirement: string
  docs?: string
  availability: 'ready' | 'missing' | 'connected' | 'not_supported'
  connected: boolean
  connectionId: string | null
  label: string | null
  lastUsedAt: string | null
  hasCredential: boolean
}

const KIND_LABELS: Record<string, string> = {
  mcp: 'MCP client',
  cli: 'Command line',
  'api-key': 'API key',
  oauth: 'OAuth',
}

const STATUS_STYLES: Record<string, string> = {
  connected: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/25',
  ready: 'text-amber-400 bg-amber-500/10 border-amber-500/25',
  missing: 'text-white/35 bg-white/5 border-white/10',
  not_supported: 'text-white/35 bg-white/5 border-white/10',
}

const STATUS_LABELS: Record<string, string> = {
  connected: 'Connected',
  ready: 'Ready',
  missing: 'Not set up',
  not_supported: 'Not supported yet',
}

async function readError(response: Response) {
  try {
    const data = await response.json()
    return data.error || 'The request could not be completed.'
  } catch {
    return 'The local server returned an unexpected response.'
  }
}

export default function AgentsPage() {
  const [agents, setAgents] = useState<AgentStatus[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [setupAgent, setSetupAgent] = useState<AgentStatus | null>(null)
  const [apiKey, setApiKey] = useState('')
  const [endpoint, setEndpoint] = useState('')
  const [label, setLabel] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/agents', { cache: 'no-store' })
      if (!response.ok) throw new Error(await readError(response))
      const data = await response.json()
      setAgents(data.agents || [])
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load the agents.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const connectedCount = useMemo(() => agents.filter((agent) => agent.connected).length, [agents])

  function openSetup(agent: AgentStatus) {
    setSetupAgent(agent)
    setApiKey('')
    setEndpoint(agent.kind === 'mcp' ? 'npm run --silent mcp' : '')
    setLabel('')
  }

  async function connect() {
    if (!setupAgent) return
    setSaving(true)
    try {
      const response = await fetch('/api/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: setupAgent.agentId,
          label: label.trim() || undefined,
          apiKey: apiKey.trim() || undefined,
          endpoint: endpoint.trim() || undefined,
        }),
      })
      if (!response.ok) throw new Error(await readError(response))
      const data = await response.json()
      setAgents(data.agents || [])
      setSetupAgent(null)
      toast.success(`${setupAgent.name} connected.`)
    } catch (connectError) {
      toast.error(connectError instanceof Error ? connectError.message : 'The agent could not be connected.')
    } finally {
      setSaving(false)
    }
  }

  async function disconnect(agent: AgentStatus) {
    try {
      const response = await fetch(`/api/agents/${encodeURIComponent(agent.agentId)}`, { method: 'DELETE' })
      if (!response.ok) throw new Error(await readError(response))
      const data = await response.json()
      setAgents(data.agents || [])
      toast.success(`${agent.name} disconnected.`)
    } catch (disconnectError) {
      toast.error(disconnectError instanceof Error ? disconnectError.message : 'The agent could not be disconnected.')
    }
  }

  return (
    <div className="mx-auto max-w-6xl p-4 pt-8 md:p-6 md:pt-10 lg:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.025em]">Agents</h1>
          <p className="mt-1 max-w-2xl text-[13px] leading-5 text-white/50">
            Connect the agents that work for you. An MCP client or a command line agent can list your accounts and
            publish or schedule posts through this workspace.
          </p>
        </div>
        <div className="flex items-center gap-4 text-[12px] text-white/45">
          <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-[#00d4aa]" />{connectedCount} connected</span>
          <span>{agents.length} agents</span>
        </div>
      </div>

      <div className="mt-7 rounded-xl border border-[#00d4aa]/15 bg-[#00d4aa]/[0.04] p-4">
        <div className="flex items-start gap-3">
          <Wand2 className="mt-0.5 h-5 w-5 shrink-0 text-[#5ee7c6]" />
          <div className="min-w-0">
            <p className="text-[13px] font-medium text-white/85">Point an agent at the MCP server</p>
            <p className="mt-1 text-[12px] leading-5 text-white/45">
              Run <code className="rounded bg-white/5 px-1 py-0.5 font-mono text-[11px]">npm run mcp</code> and add it to the
              MCP client configuration. The server exposes the social tools: list accounts, create, publish and schedule.
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="mt-6 rounded-xl border border-red-400/20 bg-red-400/5 p-4 text-[13px] text-red-200 flex items-center justify-between gap-4">
          <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" />{error}</span>
          <button onClick={() => void load()} className="shrink-0 rounded-lg border border-white/15 px-3 py-1.5 text-[12px] hover:bg-white/10">Try again</button>
        </div>
      )}

      {loading ? (
        <div className="mt-6 space-y-3">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-28 animate-pulse rounded-xl border border-white/10 bg-white/5" />)}</div>
      ) : agents.length === 0 ? (
        <div className="mt-8 rounded-xl border border-dashed border-white/15 py-14 text-center text-sm text-white/50">
          No agents are available yet.
        </div>
      ) : (
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {agents.map((agent) => {
            const kindIcon = agent.kind === 'mcp' ? <Plug className="h-3.5 w-3.5" /> : agent.kind === 'cli' ? <Terminal className="h-3.5 w-3.5" /> : <KeyRound className="h-3.5 w-3.5" />
            return (
              <article key={agent.agentId} className="flex flex-col rounded-xl border border-white/10 bg-white/[0.025] p-4 transition-colors hover:border-white/20">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white/70">
                      <Bot className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate text-[14px] font-semibold">{agent.name}</h3>
                      <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] uppercase tracking-wide text-white/35">
                        {kindIcon}{KIND_LABELS[agent.kind] ?? agent.kind}
                      </span>
                    </div>
                  </div>
                  <span className={clsx('shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-medium uppercase tracking-wide', STATUS_STYLES[agent.availability])}>
                    {STATUS_LABELS[agent.availability] ?? agent.availability}
                  </span>
                </div>

                <p className="mt-3 flex-1 text-[12px] leading-5 text-white/45">{agent.requirement}</p>

                {agent.connected && (
                  <p className="mt-2 text-[11px] text-white/35">
                    {agent.hasCredential ? 'Credential stored locally · ' : ''}
                    {agent.lastUsedAt ? `last used ${new Date(agent.lastUsedAt).toLocaleString('en-US')}` : 'not used yet'}
                  </p>
                )}

                <div className="mt-4 flex items-center gap-2">
                  {agent.connected ? (
                    <button
                      type="button"
                      onClick={() => void disconnect(agent)}
                      className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-white/15 px-3 text-[12px] text-white/65 hover:bg-white/10 hover:text-white"
                    >
                      <Unplug className="h-3.5 w-3.5" />Disconnect
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openSetup(agent)}
                      disabled={agent.availability === 'not_supported'}
                      className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-[#00d4aa] px-3.5 text-[12px] font-semibold text-[#06231d] hover:bg-[#5ee7c6] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Plug className="h-3.5 w-3.5" />Connect
                    </button>
                  )}
                  {agent.docs && (
                    <a href={agent.docs} target="_blank" rel="noreferrer" className="text-[11px] text-white/40 hover:text-white/70">
                      Docs
                    </a>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}

      <Dialog
        open={Boolean(setupAgent)}
        onClose={() => setSetupAgent(null)}
        title={setupAgent ? `${setupAgent.name} setup` : 'Agent setup'}
        description={setupAgent?.requirement}
      >
        {setupAgent && (
          <div className="space-y-5 p-5">
            {setupAgent.kind === 'api-key' && (
              <div>
                <label className="text-[11px] font-medium uppercase tracking-wider text-white/35">API key</label>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(event) => setApiKey(event.target.value)}
                  placeholder={setupAgent.requirement}
                  className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 p-3 text-[13px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa]"
                />
                <p className="mt-2 text-[11px] leading-5 text-white/35">Stored in the local database. It is never sent back to the browser.</p>
              </div>
            )}

            {setupAgent.kind === 'mcp' && (
              <div>
                <label className="text-[11px] font-medium uppercase tracking-wider text-white/35">MCP server command</label>
                <input
                  type="text"
                  value={endpoint}
                  onChange={(event) => setEndpoint(event.target.value)}
                  className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 p-3 font-mono text-[12px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa]"
                />
                <p className="mt-2 text-[11px] leading-5 text-white/35">
                  Add this command to the MCP client configuration. Every tool call then runs against this workspace.
                </p>
              </div>
            )}

            {setupAgent.kind === 'cli' && (
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                <p className="text-[12px] leading-5 text-white/55">
                  {setupAgent.requirement}. The agent calls the local API with the command line client:
                </p>
                <code className="mt-3 block break-all rounded-lg border border-white/10 bg-black/20 p-3 font-mono text-[11px] text-[#75e7c6]">
                  npm run --silent bolo -- accounts
                </code>
              </div>
            )}

            <div>
              <label className="text-[11px] font-medium uppercase tracking-wider text-white/35">Label (optional)</label>
              <input
                type="text"
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                placeholder="Marketing team laptop"
                className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 p-3 text-[13px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa]"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-white/10 pt-4">
              <button type="button" onClick={() => setSetupAgent(null)} className="rounded-lg px-4 py-2 text-[13px] text-white/55 hover:bg-white/10">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void connect()}
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg bg-[#00d4aa] px-4 py-2 text-[13px] font-semibold text-[#06231d] hover:bg-[#5ee7c6] disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                Connect
              </button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  )
}
