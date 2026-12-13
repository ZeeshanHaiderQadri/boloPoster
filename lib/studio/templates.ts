/**
 * The templates of the studio.
 *
 * Every template sits in a category and carries the colours of its preview,
 * so the slider can show what a template is about before it is used.
 */

export interface StudioTemplate {
  id: string
  category: string
  label: string
  description: string
  prompt: string
  /** Colours of the preview card. */
  preview: { from: string; via: string; to: string; mark: string }
}

export const TEMPLATE_CATEGORIES = [
  'Launch',
  'News',
  'Growth',
  'Community',
  'Personal brand',
  'Events',
] as const

export const STUDIO_TEMPLATES: StudioTemplate[] = [
  {
    id: 'launch',
    category: 'Launch',
    label: 'Product launch',
    description: 'What it is, who it is for, and why now.',
    prompt: 'Announce a new release. Say what it does, who it is for, what makes it different and what the reader should do next. Keep it clear and confident.',
    preview: { from: '#062b26', via: '#00d4aa', to: '#03110f', mark: '🚀' },
  },
  {
    id: 'feature',
    category: 'Launch',
    label: 'New feature',
    description: 'One feature, told in a paragraph.',
    prompt: 'Announce one new feature. Explain the problem it removes, what it does and who gets it. End with a short line on how to try it.',
    preview: { from: '#0b1f3a', via: '#1d9bf0', to: '#040a14', mark: '✨' },
  },
  {
    id: 'changelog',
    category: 'Launch',
    label: 'Changelog',
    description: 'Short release notes that read well.',
    prompt: 'Write a short release note. List the changes as short lines, lead with the one that matters most and keep the tone plain.',
    preview: { from: '#1a1030', via: '#a855f7', to: '#0a0616', mark: '📦' },
  },
  {
    id: 'news-digest',
    category: 'News',
    label: 'News digest',
    description: 'The headlines that matter, in a few lines.',
    prompt: 'Write a short digest of the most talked about stories of the day. Lead with one line per story, no preamble, and end with a sentence that says why it matters.',
    preview: { from: '#2b1a05', via: '#f59e0b', to: '#120b02', mark: '📰' },
  },
  {
    id: 'commentary',
    category: 'News',
    label: 'Commentary',
    description: 'A take on something that just happened.',
    prompt: 'Write a short opinion on a topic from today. Take a clear position, give one reason, and keep it to a few lines.',
    preview: { from: '#2b0f12', via: '#ef4444', to: '#120405', mark: '🧠' },
  },
  {
    id: 'hook',
    category: 'Growth',
    label: 'Strong hook',
    description: 'An opening line that stops the scroll.',
    prompt: 'Open with a line that makes a reader stop. Then deliver the value in two or three short sentences. No preamble.',
    preview: { from: '#3a0a1f', via: '#ec4899', to: '#16040c', mark: '🪝' },
  },
  {
    id: 'tips',
    category: 'Growth',
    label: 'Tips list',
    description: 'Three or four useful things.',
    prompt: 'Write a short list of tips the reader can use today. Each tip is one line and worth acting on.',
    preview: { from: '#0a2f2a', via: '#14b8a6', to: '#03110f', mark: '💡' },
  },
  {
    id: 'howto',
    category: 'Growth',
    label: 'How to',
    description: 'A clear walk through.',
    prompt: 'Explain how to do something in a few steps. Number the steps, keep every step to one line and end with the result.',
    preview: { from: '#10243a', via: '#38bdf8', to: '#04101c', mark: '🧭' },
  },
  {
    id: 'welcome',
    category: 'Community',
    label: 'Welcome post',
    description: 'Introduces the channel to new people.',
    prompt: 'Write a welcome post for a new channel. Say who it is for, what people will find and invite them to reply.',
    preview: { from: '#2a1405', via: '#fb923c', to: '#100703', mark: '👋' },
  },
  {
    id: 'question',
    category: 'Community',
    label: 'Question',
    description: 'Starts a conversation.',
    prompt: 'Ask the audience a question that invites a real answer. Keep it to one question and add a sentence of context.',
    preview: { from: '#0f2a1c', via: '#22c55e', to: '#04120a', mark: '❓' },
  },
  {
    id: 'roundup',
    category: 'Community',
    label: 'Community roundup',
    description: 'What the community made.',
    prompt: 'Write a roundup of what the community shared or built. Mention three highlights in one line each and thank the people behind them.',
    preview: { from: '#1c1030', via: '#818cf8', to: '#0a0618', mark: '🧩' },
  },
  {
    id: 'story',
    category: 'Personal brand',
    label: 'Story',
    description: 'Something that happened, and what it taught.',
    prompt: 'Write a short personal story about something that happened. Give the moment, the feeling and what it changed. Write in first person.',
    preview: { from: '#331104', via: '#f43f5e', to: '#150702', mark: '📖' },
  },
  {
    id: 'opinion',
    category: 'Personal brand',
    label: 'Point of view',
    description: 'A belief, stated plainly.',
    prompt: 'Write a short piece that states a clear opinion and backs it with one reason. No hedging, no preamble.',
    preview: { from: '#101a33', via: '#60a5fa', to: '#04080f', mark: '🗣' },
  },
  {
    id: 'behind-scenes',
    category: 'Personal brand',
    label: 'Behind the scenes',
    description: 'How the work actually got done.',
    prompt: 'Write a behind the scenes post about how something was built. Mention one problem that came up and how it was solved.',
    preview: { from: '#1f1f12', via: '#a3e635', to: '#0a0a06', mark: '🔧' },
  },
  {
    id: 'event',
    category: 'Events',
    label: 'Event invite',
    description: 'Date, place and what to do.',
    prompt: 'Write an invitation to an event. Say what it is, when and where it is, who it is for and how to join.',
    preview: { from: '#2b0a05', via: '#f97316', to: '#120401', mark: '🎟' },
  },
  {
    id: 'recap',
    category: 'Events',
    label: 'Event recap',
    description: 'What happened, what is next.',
    prompt: 'Write a short recap of an event. Say what happened, one highlight and what comes next.',
    preview: { from: '#0f2417', via: '#4ade80', to: '#04120a', mark: '🎉' },
  },
  {
    id: 'webinar',
    category: 'Events',
    label: 'Webinar',
    description: 'A session people can join.',
    prompt: 'Write a short invitation to a session. Say the topic, who it is for, what they will leave with and when it starts.',
    preview: { from: '#20102e', via: '#c084fc', to: '#0c0516', mark: '🎥' },
  },
]

export function templatesByCategory(): { category: string; templates: StudioTemplate[] }[] {
  return TEMPLATE_CATEGORIES.map((category) => ({
    category,
    templates: STUDIO_TEMPLATES.filter((template) => template.category === category),
  })).filter((group) => group.templates.length > 0)
}
