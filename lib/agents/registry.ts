/**
 * The agents that can be connected to Bolo Poster.
 *
 * Every agent is reached in one of four ways, and the connector decides how
 * the agent authenticates and how work reaches the app:
 *
 * - `api-key`  the agent runs on its own API key and Bolo Poster only needs
 *              to know it is available
 * - `cli`      the agent runs as a command line tool on the same machine and
 *              calls the local API or the MCP server
 * - `mcp`      the agent speaks the Model Context Protocol and connects to
 *              the MCP server this project ships
 * - `oauth`    the agent authorizes against Bolo Poster itself
 */
export type AgentConnectionKind = 'api-key' | 'cli' | 'mcp' | 'oauth'

export interface AgentDefinition {
  id: string
  name: string
  kind: AgentConnectionKind
  /** What the agent needs before it can work with this workspace. */
  requirement: string
  /** Environment variable that holds the credential, for api-key agents. */
  envVar?: string
  /** Executable that has to be on the path, for cli agents. */
  command?: string
  /** Where the agent documentation lives. */
  docs?: string
}

export const AGENT_CATALOG: AgentDefinition[] = [
  {
    id: 'claude-code',
    name: 'Claude Code',
    kind: 'mcp',
    requirement: 'Connect to the Bolo Poster MCP server',
    docs: 'https://docs.anthropic.com/en/docs/claude-code',
  },
  {
    id: 'claude-desktop',
    name: 'Claude Desktop',
    kind: 'mcp',
    requirement: 'Connect to the Bolo Poster MCP server',
    docs: 'https://modelcontextprotocol.io/docs/develop/connect-local-servers',
  },
  {
    id: 'cursor',
    name: 'Cursor',
    kind: 'mcp',
    requirement: 'Add the Bolo Poster MCP server',
    docs: 'https://docs.cursor.com/context/model-context-protocol',
  },
  {
    id: 'codex',
    name: 'Codex',
    kind: 'cli',
    requirement: 'Run the Bolo Poster CLI on this machine',
    command: 'codex',
  },
  {
    id: 'ai-agents-cli',
    name: 'AI Agents CLI',
    kind: 'cli',
    requirement: 'Run the Bolo Poster CLI on this machine',
    command: 'ai-agents',
  },
  {
    id: 'gemini-cli',
    name: 'Gemini CLI',
    kind: 'cli',
    requirement: 'Run the Bolo Poster CLI on this machine',
    command: 'gemini',
  },
  {
    id: 'claude',
    name: 'Claude',
    kind: 'api-key',
    requirement: 'An Anthropic API key',
    envVar: 'ANTHROPIC_API_KEY',
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    kind: 'api-key',
    requirement: 'An OpenAI API key',
    envVar: 'OPENAI_API_KEY',
  },
  {
    id: 'openai-dots',
    name: 'OpenAI Dots',
    kind: 'api-key',
    requirement: 'An OpenAI API key',
    envVar: 'OPENAI_API_KEY',
  },
  {
    id: 'codex-api',
    name: 'Codex API',
    kind: 'api-key',
    requirement: 'An OpenAI API key',
    envVar: 'OPENAI_API_KEY',
  },
  {
    id: 'gemini',
    name: 'Gemini',
    kind: 'api-key',
    requirement: 'A Google AI API key',
    envVar: 'GOOGLE_GENERATIVE_AI_API_KEY',
  },
  {
    id: 'grok',
    name: 'Grok',
    kind: 'api-key',
    requirement: 'An xAI API key',
    envVar: 'XAI_API_KEY',
  },
  {
    id: 'grok-build',
    name: 'Grok Build',
    kind: 'cli',
    requirement: 'The Grok Build CLI on this machine',
    command: 'grok',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    kind: 'api-key',
    requirement: 'A DeepSeek API key',
    envVar: 'DEEPSEEK_API_KEY',
  },
  {
    id: 'kimi-k3',
    name: 'Kimi K3',
    kind: 'api-key',
    requirement: 'A Moonshot API key',
    envVar: 'MOONSHOT_API_KEY',
  },
  {
    id: 'perplexity',
    name: 'Perplexity Computer',
    kind: 'api-key',
    requirement: 'A Perplexity API key',
    envVar: 'PERPLEXITY_API_KEY',
  },
  {
    id: 'muse',
    name: 'Muse',
    kind: 'api-key',
    requirement: 'A Muse API key',
    envVar: 'MUSE_API_KEY',
  },
  {
    id: 'manus',
    name: 'Manus',
    kind: 'api-key',
    requirement: 'A Manus API key',
    envVar: 'MANUS_API_KEY',
  },
  {
    id: 'cue',
    name: 'Cue',
    kind: 'api-key',
    requirement: 'A Cue API key',
    envVar: 'CUE_API_KEY',
  },
  {
    id: 'hermes',
    name: 'Hermes Agent',
    kind: 'cli',
    requirement: 'The Hermes CLI on this machine',
    command: 'hermes',
  },
  {
    id: 'openclaw',
    name: 'OpenClaw',
    kind: 'cli',
    requirement: 'The OpenClaw CLI on this machine',
    command: 'openclaw',
  },
  {
    id: 'nanoclaw',
    name: 'Nanoclaw',
    kind: 'cli',
    requirement: 'The Nanoclaw CLI on this machine',
    command: 'nanoclaw',
  },
  {
    id: 'rakazo',
    name: 'Rakazo',
    kind: 'api-key',
    requirement: 'A Rakazo API key',
    envVar: 'RAKAZO_API_KEY',
  },
  {
    id: 'paperclip',
    name: 'Paperclip',
    kind: 'api-key',
    requirement: 'A Paperclip API key',
    envVar: 'PAPERCLIP_API_KEY',
  },
  {
    id: 'mcp-server',
    name: 'MCP Server',
    kind: 'mcp',
    requirement: 'Point any MCP client at the local server',
  },
  {
    id: 'claude-duet',
    name: 'Claude Duet',
    kind: 'api-key',
    requirement: 'An Anthropic API key',
    envVar: 'ANTHROPIC_API_KEY',
  },
  {
    id: 'claude-cowork',
    name: 'Claude Cowork',
    kind: 'api-key',
    requirement: 'An Anthropic API key',
    envVar: 'ANTHROPIC_API_KEY',
  },
]

export const AGENT_IDS: string[] = AGENT_CATALOG.map((agent) => agent.id)

const AGENT_BY_ID = new Map<string, AgentDefinition>(AGENT_CATALOG.map((agent) => [agent.id, agent]))

export function getAgent(agentId: string): AgentDefinition | undefined {
  return AGENT_BY_ID.get(agentId)
}
