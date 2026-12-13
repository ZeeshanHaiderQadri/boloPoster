# Bolo Poster - AI Social Media Management Platform

A superior social media content creation and scheduling platform that surpasses Postiz, designed as both a standalone web application and a Bolo Agent skill plugin.

## Features

- **AI-Powered Content Generation**: Generate optimized content for multiple social platforms using OpenAI, Anthropic, Google, or local models
- **Multi-Platform Publishing**: One post can be submitted to all connected social media platforms simultaneously
- **Beautiful Higsfield-Inspired GUI**: Modern, glass-morphism design with switchable color themes
- **Smart Scheduling**: Drag-and-drop calendar with timezone-aware scheduling
- **Bolo Agent Integration**: Full plugin/skill support for the Bolo Agent desktop app
- **Real-Time Previews**: See exactly how your post will look on each platform

## Tech Stack

### Frontend (Web Dashboard)
- **Framework**: Next.js 14 with App Router
- **Styling**: Tailwind CSS with glass-morphism effects
- **Animations**: Framer Motion
- **UI Components**: Shadcn/UI-inspired

### Backend (API)
- **Framework**: NestJS
- **Database**: PostgreSQL with Prisma ORM
- **Queue**: BullMQ with Redis
- **Authentication**: JWT with NextAuth.js

### AI Engine
- OpenAI GPT-4o, Claude 3.5, Gemini 1.5 Pro
- Local model support via Ollama

### Bolo Agent Plugin
- MCP-compatible tools
- Type-safe skill definitions

## Project Structure

```
bolo-poster/
├── package.json          # Monorepo root config
├── turbo.json            # Turborepo pipeline config
├── tsconfig.json         # TypeScript configuration
├── packages/
│   ├── core/             # Shared types, interfaces, and utilities
│   ├── api/              # NestJS backend API
│   ├── web/              # Next.js frontend dashboard
│   ├── plugins/          # Bolo Agent skill plugin
│   └── scheduler/        # Redis/BullMQ worker service
└── README.md
```

## Social Connections

Bolo Poster authorizes against social accounts through real provider OAuth and
stores the resulting tokens in the local SQLite database (`SocialAccount`
table). Nine platforms have a working adapter:

| Platform | Client id variable | Notes |
|----------|--------------------|-------|
| X / Twitter | `X_API_KEY` | OAuth 2.0, HTTP Basic token endpoint |
| Instagram | `INSTAGRAM_CLIENT_ID` | Professional account linked to a Facebook Page |
| Facebook | `FACEBOOK_CLIENT_ID` | Posts target a Page, not a profile |
| Threads | `THREADS_CLIENT_ID` | `threads_basic`, `threads_content_publish` |
| TikTok | `TIKTOK_CLIENT_KEY` | Token endpoint expects `client_key` |
| YouTube | `YOUTUBE_CLIENT_ID` | Offline access requested for refresh tokens |
| LinkedIn | `LINKEDIN_CLIENT_ID` | OpenID Connect scopes (`openid profile email`) |
| Pinterest | `PINTEREST_CLIENT_ID` | `pins:read`, `pins:write` |
| Reddit | `REDDIT_CLIENT_ID` | "script" app type, HTTP Basic token endpoint |

Every platform reads its client secret from a matching `*_CLIENT_SECRET`
variable. Redirect URIs are optional — they default to
`{APP_URL}/api/oauth/<platform>/callback`.

Setup per platform:

1. Create an app with the provider and enable the scopes listed in
   `.env.example`.
2. Add the credentials to `.env.local` and restart the dev server.
3. Open **Connections**, pick the platform and authorize.

The catalog of platforms the dashboard renders lives in
`src/lib/platform-catalog.ts`; provider endpoints and token rules live in
`lib/oauth/providers.ts`. Platforms without an adapter are listed for
planning purposes and cannot be connected yet.

## Agents

Agents drive Bolo Poster through the **Model Context Protocol**. The MCP
server exposes the social tools of the workspace, so an agent can list the
connected accounts, write a post, publish it and schedule it.

```bash
npm run mcp
```

Point the agent at that command:

```json
{
  "mcpServers": {
    "bolo-poster": {
      "command": "npm",
      "args": ["run", "--silent", "mcp"],
      "cwd": "/path/to/bolo-poster"
    }
  }
}
```

| Tool | What it does |
|---|---|
| `social_list_accounts` | the connected social accounts |
| `social_list_posts` | recent posts with the state of every delivery |
| `social_create_post` | create a post for one or more accounts |
| `social_post_now` | publish a post immediately |
| `social_schedule_post` | schedule a post for later |
| `social_list_schedules` | what is scheduled and when |

Set `BOLO_AGENT_ID` when starting the server to attribute the work to one of
the agents in the **Agents** page of the dashboard.

Agents that cannot speak MCP can use the command line client instead:

```bash
npm run --silent bolo -- accounts
npm run --silent bolo -- posts --limit 10
npm run --silent bolo -- create --text "Launch day" --accounts <id>
npm run --silent bolo -- publish <post-id>
```

The **Agents** page lists every supported agent with what it needs: an MCP
client, a command line tool on this machine, or an API key.

## Connecting an account

There are three ways to connect, and none of them asks a normal user for
developer credentials.

**Sign in on the provider's page.** The platforms with an OAuth adapter open
the provider's own sign in page, the user authorises there, and Bolo Poster
gets the token back. The person who runs the workspace sets the provider up
once — either in the environment or straight in the app, under
**Connections → Set up** — by pasting the client id and the client secret of
an app they created in the provider's developer console.

**Connect with a token.** Telegram, Discord, Bluesky, Mastodon, WordPress,
DEV.to, Lemmy, Hashnode and Dribbble have no OAuth app for the user to
create. For those, the user copies one credential from the platform and pastes
it into the form. Bolo Poster checks it with the platform before it is stored.

One credential can open several accounts. A Telegram bot token, for example,
opens every channel that bot administers, and each of them becomes a target of
its own, so a single post can go to many channels at once. The dialog finds
those chats by itself: paste the token, and the app asks Telegram which chats
the bot has been added to.

**Not built yet.** The rest of the catalog is listed so the plan is visible.

## Publishing

A connected account can publish. Write a post in **Content Calendar**, pick the
accounts to send it to, then publish it right away or schedule it.

A post is a master record that fans out into one delivery per account, so the
same content can go to several platforms and each delivery keeps its own
result, permalink and error message.

| Platform | Text | Media | Notes |
|----------|------|-------|-------|
| X / Twitter | yes | — | Media needs the legacy upload endpoint, so this connector is text only |
| Instagram | — | image or video | The account must be a professional account linked to a Page, and the media has to be a public URL |
| Facebook | yes | image or video | Posts go to the Page, with a public media URL |
| Threads | yes | image or video | Two step container and publish, with the container polled for video |
| TikTok | — | video | Direct post from a public video URL, with the publish status polled |
| YouTube | title and description | video | The file is uploaded from the local library |
| LinkedIn | yes | — | Published as the member, text only |
| Pinterest | title and description | image | The first board of the account is used |
| Reddit | yes | — | Posted as a self post to the profile |

Media rules differ per provider: X and YouTube accept the bytes of a file in
the local library, while the other providers fetch the media themselves and
therefore need a publicly reachable URL. A delivery that cannot be satisfied
fails with that reason instead of failing silently.

### Scheduled posts

Scheduled posts are published by the worker:

```bash
npm run worker
```

It polls for schedules that are due and claims each one, so two workers never
publish the same post twice.

### Scripts

- `npm run dev` - Start the dashboard
- `npm run build` / `npm run start` - Production build and server
- `npm run worker` - Publish scheduled posts
- `npm run typecheck` - TypeScript check
- `npm test` - Test suite
- `npx prisma migrate dev` - Apply database migrations

## Development

### Prerequisites
- Node.js 18+
- pnpm
- PostgreSQL
- Redis

### Installation

```bash
# Clone the repository
git clone <repository-url>
cd bolo-poster

# Install dependencies
pnpm install

# Setup environment
cp .env.example .env
# Configure variables

# Start development servers
pnpm dev
```

### Available Scripts

- `pnpm dev` - Start all services in development mode
- `pnpm build` - Build all packages
- `pnpm test` - Run tests

## Color Themes

The design system supports switchable color schemes:

- **Light** - Clean white background with dark text
- **Dark** - Elegant dark mode with neon accents
- **Green** - Fresh green accents
- **Yellow** - Warm yellow highlights  
- **Blue** - Cool blue tones

## Bolo Agent Integration

Install the plugin in your Bolo Agent desktop app:

```bash
# Using skills CLI
npx skills add bolo-poster

# Or use as a MCP server
node packages/plugins/dist/mcp-server.js
```

### Available Tools

| Tool | Description |
|------|-------------|
| `social_generate_content` | Generate AI-powered content for multiple platforms |
| `social_schedule_post` | Schedule a post for future publishing |
| `social_post_now` | Publish a post immediately to all platforms |
| `social_connect_platform` | Connect a social media account |
| `social_list_accounts` | List all connected social accounts |
| `social_list_schedules` | List all scheduled posts |

## Architecture

The system follows a **headless social engine** pattern with two primary consumers:

1. **Web Dashboard** - A visual playground for content creation with real-time previews
2. **Bolo Agent Plugin** - MCP tools exposing the platform's capabilities

### Key Components

- **AI Studio Module**: Manages multi-modal generation (text, image, video)
- **Social Bridge**: Platform-specific adapters for Twitter, LinkedIn, Instagram, Facebook, TikTok, YouTube
- **MasterPost System**: One content entity fans out to platform-specific deliveries
- **Scheduler & Calendar**: Visual drag-and-drop with timezone-aware scheduling

## License

MIT