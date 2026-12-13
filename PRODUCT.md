# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js 14 (App Router), Tailwind CSS, TypeScript, Framer Motion, Prisma, Redis/BullMQ

## Users

**Primary:** Social media managers and agencies managing multiple client accounts across platforms, needing efficiency and scale.
**Secondary:** Creator entrepreneurs building personal brands who need content ideation + scheduling in one tool.
**Tertiary:** Marketing teams at SMBs coordinating brand voice across channels with approval workflows.

## Product Purpose

Bolo Poster is a superior alternative to Postiz that combines AI-powered content generation (supporting local Ollama models + major API providers), multi-platform publishing, and a beautiful visual content studio — all as a Bolo Agent plugin. It makes possible: generating on-brand content for 6+ platforms simultaneously, scheduling with a visual calendar, creating images/video in a Canvas editor, and doing it all locally or via APIs without vendor lock-in. Success means social media managers cut content creation time by 80% while maintaining brand quality across every channel.

## Positioning

The only social media tool that is: (1) Local-first AI — run Ollama models for privacy/cost, plus OpenAI/Anthropic/Google with no vendor lock-in; (2) Bolo Agent native — MCP-compatible skill plugin that works inside the Bolo ecosystem, not a standalone SaaS; (3) Visual studio + scheduler — Canvas-like editor for creating images/video with AI, not just text scheduling.

## Operating Context

- Workflows: Content ideation → AI generation → Visual editing → Multi-platform scheduling → Publishing → Analytics
- Environments: Browser-based dashboard, Bolo Agent chat interface, local development
- Tools: Ollama (local), OpenAI/Anthropic/Google APIs, Twitter/LinkedIn/Instagram/Facebook/TikTok/YouTube APIs
- Rituals: Weekly content planning, daily scheduling, real-time engagement monitoring

## Capabilities and Constraints

**Confirmed functionality:**
- AI content generation for 6+ social platforms (text + image prompts)
- Visual Canvas editor for image/video creation
- Multi-platform scheduling with calendar view
- OAuth connections for all major platforms
- Theme system: light, dark, green, yellow, blue with glass-morphism
- Bolo Agent plugin with 6 MCP tools (generate, schedule, publish, connect, list accounts, list schedules)

**Technical constraints:**
- Next.js 14 App Router, Tailwind, TypeScript stack is fixed
- Bolo Agent plugin compatibility (MCP tool definitions) must remain functional
- Existing 5-theme CSS variable system and glass-morphism effects are established
- Prisma schema for posts, schedules, integrations, accounts
- Redis + BullMQ for background job processing

## Brand Commitments

- Name: Bolo Poster (established)
- Voice: Professional, efficient, empowering — "Your content, amplified"
- Visual identity: Glass-morphism, neon accents (#00f5ff cyan), gradient text, smooth motion
- Personality: Powerful but approachable, local-first privacy respecting

## Evidence on Hand

- Working dashboard at `/` with stat cards, recent posts, theme switcher
- Theme system implemented in `styles/globals.css` and `styles/theme.css`
- Components: Button, Card, Input, ThemeSwitcher in `components/ui/`
- Providers: ThemeProvider, ToastProvider in `components/providers/`
- AI engine service: `src/lib/ai-engine.ts` (multi-provider support)
- Social adapters: `src/lib/social-adapters.ts` (6 platforms)
- Scheduler: `src/lib/scheduler.ts` (Redis/BullMQ)
- Plugin: `packages/plugins/src/bolo-skill.ts` (MCP tools)
- Database schema: `prisma/schema.prisma`

## Product Principles

1. **Local-first privacy** — Users own their models and data; cloud APIs are optional
2. **One workspace, all platforms** — Single content creation flow publishes everywhere
3. **Visual-first creation** — AI generates both text and visual assets in a unified studio
4. **Agent-native, not SaaS** — Lives inside Bolo ecosystem, extensible via MCP
5. **Craft over templates** — Glass-morphism, motion, and neon accents express quality

## Accessibility & Inclusion

- WCAG 2.2 AA compliance required
- Reduced motion support via `prefers-reduced-motion`
- High contrast mode via theme system
- Keyboard navigation for all interactive elements
- Screen reader compatible with proper ARIA labels