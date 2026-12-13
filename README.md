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