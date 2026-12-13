import { ApiError } from '../api'
import { PublishError, type PublishResult, type ResolvedMedia } from '../publish/types'

/**
 * The platforms that are connected with a credential instead of a redirect.
 *
 * They have no OAuth app for the user to create: the user copies one token
 * from the platform and posts with it. The token stays in the local
 * database, exactly like the OAuth tokens do.
 */
export interface QuickField {
  key: string
  label: string
  placeholder: string
  required: boolean
  type?: 'text' | 'password'
  hint?: string
}

export interface QuickAccount {
  providerAccountId: string
  name?: string
  handle?: string
}

export interface KnownChat {
  id: string
  /** The numeric chat id, so the bot's own chat can be recognised. */
  numericId?: string
  name: string
  username?: string
  type?: string
}

export interface ResolveContext {
  /** The chats this credential opened before. */
  knownChats?: KnownChat[]
}

export interface QuickConnector {
  platform: string
  name: string
  /** What the user has to get from the platform. */
  requirement: string
  /** Where to get it. */
  guide: string
  /** The steps, in order, that lead to a working connection. */
  steps: string[]
  docs?: string
  fields: QuickField[]
  /**
   * Checks the credential and returns every account it opens. One Telegram
   * bot token, for example, administers any number of channels and all of
   * them become targets at once.
   *
   * The chats that were opened before are handed in, because a provider
   * hands an update out only once and would otherwise report nothing.
   */
  resolve(values: Record<string, string>, context?: ResolveContext): Promise<QuickAccount[]>
  /** Posts a message with the credential. */
  publish(values: Record<string, string>, content: string, media: ResolvedMedia[]): Promise<PublishResult>
  /** The field that holds the secret when the connection is stored. */
  secretField: string
  /** The field that holds the id of the account when it is stored. */
  idField?: string
}

async function readJson(url: string, init: RequestInit = {}, attempt = 0): Promise<any> {
  let response: Response
  try {
    response = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(20_000),
      cache: 'no-store',
    })
  } catch (error) {
    // A connection that drops once is worth a second try.
    if (attempt === 0) {
      await new Promise((resolve) => setTimeout(resolve, 1500))
      return readJson(url, init, 1)
    }
    const name = error instanceof Error ? error.name : ''
    if (name === 'TimeoutError' || name === 'AbortError') {
      throw new PublishError('The platform did not answer in time. Try again in a moment.', 'publish_failed')
    }
    if (name === 'TypeError') {
      throw new PublishError('The address of the platform could not be built from what was filled in.', 'publish_failed')
    }
    throw new PublishError(
      'The platform could not be reached. Check the internet connection of this machine.',
      'publish_failed',
    )
  }
  const text = await response.text()
  let payload: any = null
  if (text) {
    try {
      payload = JSON.parse(text)
    } catch {
      payload = text
    }
  }
  if (!response.ok) {
    const detail =
      payload?.message ||
      payload?.description ||
      payload?.error_description ||
      payload?.error ||
      (typeof payload === 'string' ? payload.slice(0, 200) : '')
    throw new PublishError(detail || `The platform returned ${response.status}`, 'publish_failed')
  }
  return payload
}

function requireValue(values: Record<string, string>, key: string, label: string): string {
  const value = values[key]?.trim()
  if (!value) throw new ApiError(`${label} is needed`, 400)
  return value
}

/** Accepts a channel name, its id, or the link people copy from Telegram. */
function normaliseTelegramChat(value: string): string {
  const trimmed = value.trim()
  const link = /^https?:\/\/(?:t\.me|telegram\.me)\/(?:s\/)?([^/?#]+)/i.exec(trimmed)
  if (link) return `@${link[1]}`
  if (trimmed.startsWith('@')) return trimmed
  // A numeric chat id stays a number. Telegram does not know "@123456789".
  if (/^-?\d+$/.test(trimmed)) return trimmed
  return `@${trimmed}`
}

function normaliseSite(site: string): string {
  const trimmed = site.trim().replace(/\/+$/, '')
  if (!/^https?:\/\//i.test(trimmed)) throw new ApiError('The site address needs to start with http:// or https://', 400)
  return trimmed
}

const TELEGRAM_TOKEN_PATTERN = /^\d{5,}:[A-Za-z0-9_-]{25,}$/

const telegram: QuickConnector = {
  platform: 'telegram',
  name: 'Telegram',
  requirement: 'A bot token and the chat or channel it posts to',
  guide: 'One bot token opens every channel that bot administers. Add the bot to a channel as an administrator, and it becomes a target here.',
  steps: [
    'Create the bot in @BotFather and copy its token',
    'Add the bot to your channel as an administrator and post one message there, or write to the bot yourself',
    'Paste the token here and press "Find my channels"',
    'For a private chat, the number that @userinfobot gives you works as well',
  ],
  docs: 'https://core.telegram.org/bots#botfather',
  fields: [
    { key: 'token', label: 'Bot token', placeholder: '123456789:AAH...', required: true, type: 'password', hint: 'From @BotFather' },
    { key: 'chatId', label: 'Channel or chat (optional)', placeholder: 'leave empty to find every channel', required: false, hint: 'Only needed for a chat the app cannot see yet. A number, an @name, or the link all work.' },
  ],
  async resolve(values, context) {
    const token = requireValue(values, 'token', 'The bot token').replace(/\s+/g, '')
    if (!TELEGRAM_TOKEN_PATTERN.test(token)) {
      throw new PublishError(
        'That does not look like a bot token. Copy it again from @BotFather, it looks like 123456789:AAH...',
        'publish_failed',
      )
    }

    let me: any
    try {
      me = await readJson(`https://api.telegram.org/bot${token}/getMe`)
    } catch {
      throw new PublishError(
        'Telegram rejected the bot token. Copy it again from @BotFather, it often has a space in it.',
        'publish_failed',
      )
    }
    if (!me.ok) {
      throw new PublishError('Telegram rejected the bot token. Copy it again from @BotFather.', 'publish_failed')
    }
    const botId = String(me.result?.id ?? '')

    // Every chat the bot has seen is a target: one token, many channels.
    // The ones from before are kept, because telegram hands an update out
    // only once and the second look would come back empty.
    const merged = new Map<string, KnownChat>()
    for (const chat of context?.knownChats ?? []) merged.set(chat.id, chat)
    for (const chat of await discoverTelegramChats(token)) merged.set(chat.id, chat)
    const chats = Array.from(merged.values())

    // A chat that was pasted by hand is checked and added.
    let pastedTheBot = false
    const requested = values.chatId?.trim()
    if (requested) {
      const chatId = normaliseTelegramChat(requested)
      let chat: any = null
      try {
        chat = await readJson(`https://api.telegram.org/bot${token}/getChat?chat_id=${encodeURIComponent(chatId)}`)
      } catch {
        chat = null
      }
      if (!chat?.ok) {
        throw new PublishError(
          'Telegram did not find that chat. Use the @name of the channel, or let the button find it.',
          'publish_failed',
        )
      }
      if (String(chat.result?.id ?? '') === botId) {
        pastedTheBot = true
      } else {
        const access = await checkChatAccess(token, chatId)
        if (!access.canPost) {
          throw new PublishError(access.reason, 'not_connected')
        }
        // A chat that was named by hand wins. Only that one is connected, so
        // nobody gets the channels of the bot they did not ask for.
        const id = chat.result?.username ? `@${chat.result.username}` : String(chat.result.id)
        return [{
          providerAccountId: id,
          name: chat.result?.title || chat.result?.first_name || id,
          handle: chat.result?.username ? `@${chat.result.username}` : undefined,
        }]
      }
    }

    const targets = chats.filter((chat) => chat.numericId !== botId && chat.id !== botId)
    if (!targets.length) {
      const botName = me.result?.username ? `@${me.result.username}` : 'the bot'
      if (pastedTheBot) {
        throw new PublishError(
          `${me.result?.username ? `@${me.result.username}` : 'That'} is the bot itself, and a bot cannot post to itself. Pick a chat from the list, or enter the id of a channel where the bot is an administrator.`,
          'bot_itself',
        )
      }
      throw new PublishError(
        `${botName} has not received anything yet. Send it any message in Telegram, or post in a channel where it is an administrator, then press "Find my channels" again.`,
        'no_chats',
      )
    }

    return targets.map((chat) => ({
      providerAccountId: chat.id,
      name: chat.name,
      handle: chat.username,
    }))
  },

  async publish(values, content) {
    const token = requireValue(values, 'token', 'The bot token').replace(/\s+/g, '')
    const chatId = normaliseTelegramChat(requireValue(values, 'chatId', 'The channel'))
    let data: any
    try {
      data = await readJson(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text: content, disable_web_page_preview: false }),
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      if (message.includes('not a member of the channel')) {
        throw new PublishError(
          'The bot is not in that channel. Add BoloBabu_bot to it as an administrator, then publish again.',
          'not_connected',
        )
      }
      if (message.includes('bot is not a member')) {
        throw new PublishError(
          'The bot is not in that chat. Add it to the group or channel as an administrator, then publish again.',
          'not_connected',
        )
      }
      throw error
    }
    if (!data.ok) throw new PublishError('Telegram rejected the message', 'publish_failed')
    return { externalId: String(data.result?.message_id ?? ''), externalUrl: `https://t.me/c/${chatId.replace('-100', '')}/${data.result?.message_id ?? ''}` }
  },
  secretField: 'token',
  idField: 'chatId',
}

const discord: QuickConnector = {
  platform: 'discord',
  name: 'Discord',
  requirement: 'A bot token and the channel it posts to',
  guide: 'Create a bot in the Discord developer portal, invite it to your server with the send messages permission, then copy the id of the channel it should post in.',
  docs: 'https://discord.com/developers/applications',
  steps: [
    'Create an application in the Discord developer portal',
    'Create a bot and copy its token',
    'Invite the bot to the server with the send messages permission',
    'Paste the token and the channel id here',
  ],
  fields: [
    { key: 'token', label: 'Bot token', placeholder: 'MTIz...', required: true, type: 'password', hint: 'From the bot page of your application' },
    { key: 'channelId', label: 'Channel id', placeholder: '123456789012345678', required: true, hint: 'Enable developer mode in Discord to copy it, and give the bot the send messages permission' },
  ],
  async resolve(values) {
    const token = requireValue(values, 'token', 'The bot token')
    const channelId = requireValue(values, 'channelId', 'The channel id')
    const channel = await readJson(`https://discord.com/api/v10/channels/${encodeURIComponent(channelId)}`, {
      headers: { Authorization: `Bot ${token}` },
    })
    return [{ providerAccountId: channelId, name: channel?.name ?? 'Discord channel' }]
  },
  async publish(values, content) {
    const token = requireValue(values, 'token', 'The bot token')
    const channelId = requireValue(values, 'channelId', 'The channel id')
    const data = await readJson(`https://discord.com/api/v10/channels/${encodeURIComponent(channelId)}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bot ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ content }),
    })
    return { externalId: data?.id, externalUrl: data?.id ? `https://discord.com/channels/${channelId}/${data.id}` : undefined }
  },
  secretField: 'token',
  idField: 'channelId',
}

const bluesky: QuickConnector = {
  platform: 'bluesky',
  name: 'Bluesky',
  requirement: 'Your handle and an app password',
  guide: 'Open Settings, App passwords, create one and use it together with your handle.',
  docs: 'https://bsky.app/settings/app-passwords',
  steps: [
    'Open the app passwords in your Bluesky settings',
    'Create an app password',
    'Paste your handle and the app password here',
  ],
  fields: [
    { key: 'handle', label: 'Handle', placeholder: 'you.bsky.social', required: true },
    { key: 'password', label: 'App password', placeholder: 'xxxx-xxxx-xxxx-xxxx', required: true, type: 'password', hint: 'Never your account password' },
  ],
  async resolve(values) {
    const handle = requireValue(values, 'handle', 'The handle')
    const password = requireValue(values, 'password', 'The app password')
    const session = await readJson('https://bsky.social/xrpc/com.atproto.server.createSession', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: handle, password }),
    })
    return [{ providerAccountId: session.did ?? handle, name: session.handle ?? handle, handle: session.handle ?? handle }]
  },
  async publish(values, content) {
    const handle = requireValue(values, 'handle', 'The handle')
    const password = requireValue(values, 'password', 'The app password')
    const session = await readJson('https://bsky.social/xrpc/com.atproto.server.createSession', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: handle, password }),
    })
    const record = await readJson('https://bsky.social/xrpc/com.atproto.repo.createRecord', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.accessJwt}` },
      body: JSON.stringify({
        repo: session.did,
        collection: 'app.bsky.feed.post',
        record: { $type: 'app.bsky.feed.post', text: content, createdAt: new Date().toISOString() },
      }),
    })
    const uri = record?.uri
    const rkey = uri?.split('/').pop()
    return { externalId: uri, externalUrl: uri ? `https://bsky.app/profile/${session.handle}/post/${rkey}` : undefined }
  },
  secretField: 'password',
}

const mastodon: QuickConnector = {
  platform: 'mastodon',
  name: 'Mastodon',
  requirement: 'Your instance and an access token',
  guide: 'In your instance settings open Preferences, then Account, then the Access token tab and generate one.',
  docs: 'https://docs.joinmastodon.org/api/oauth-scopes/',
  steps: [
    'Open your instance, then Preferences, then Account, then the Access token tab',
    'Generate a token',
    'Paste the instance and the token here',
  ],
  fields: [
    { key: 'instance', label: 'Instance', placeholder: 'mastodon.social', required: true },
    { key: 'token', label: 'Access token', placeholder: 'ghp_...', required: true, type: 'password' },
  ],
  async resolve(values) {
    const instance = requireValue(values, 'instance', 'The instance')
    const token = requireValue(values, 'token', 'The access token')
    const account = await readJson(`https://${instance}/api/v1/accounts/verify_credentials`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    return [{ providerAccountId: String(account.id), name: account.display_name || account.acct, handle: `@${account.acct}` }]
  },
  async publish(values, content) {
    const instance = requireValue(values, 'instance', 'The instance')
    const token = requireValue(values, 'token', 'The access token')
    const status = await readJson(`https://${instance}/api/v1/statuses`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: content }),
    })
    return { externalId: String(status.id), externalUrl: status.url }
  },
  secretField: 'token',
}

const wordpress: QuickConnector = {
  platform: 'wordpress',
  name: 'WordPress',
  requirement: 'Your site, your user name and an application password',
  guide: 'In your WordPress profile open Application Passwords, create one and use it with your user name.',
  docs: 'https://wordpress.org/documentation/article/application-passwords/',
  steps: [
    'Open your WordPress profile',
    'Create an application password',
    'Paste the site address, your user name and the application password here',
  ],
  fields: [
    { key: 'site', label: 'Site address', placeholder: 'https://example.com', required: true },
    { key: 'username', label: 'User name', placeholder: 'admin', required: true },
    { key: 'appPassword', label: 'Application password', placeholder: 'xxxx xxxx xxxx xxxx', required: true, type: 'password' },
  ],
  async resolve(values) {
    const site = normaliseSite(requireValue(values, 'site', 'The site address'))
    const username = requireValue(values, 'username', 'The user name')
    const appPassword = requireValue(values, 'appPassword', 'The application password')
    const me = await readJson(`${site}/wp-json/wp/v2/users/me`, {
      headers: { Authorization: `Basic ${Buffer.from(`${username}:${appPassword}`).toString('base64')}` },
    })
    return [{ providerAccountId: String(me.id), name: me.name || username, handle: `@${me.slug ?? username}` }]
  },
  async publish(values, content) {
    const site = normaliseSite(requireValue(values, 'site', 'The site address'))
    const username = requireValue(values, 'username', 'The user name')
    const appPassword = requireValue(values, 'appPassword', 'The application password')
    const title = content.split('\n')[0].slice(0, 120)
    const post = await readJson(`${site}/wp-json/wp/v2/posts`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${username}:${appPassword}`).toString('base64')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title, content, status: 'publish' }),
    })
    return { externalId: String(post.id), externalUrl: post.link }
  },
  secretField: 'appPassword',
}

const devto: QuickConnector = {
  platform: 'devto',
  name: 'DEV.to',
  requirement: 'Your API key',
  guide: 'Open your DEV.to settings, find API keys and generate one.',
  docs: 'https://developers.forem.com/api',
  steps: [
    'Open the settings of your DEV.to account',
    'Generate an API key',
    'Paste the key here',
  ],
  fields: [
    { key: 'apiKey', label: 'API key', placeholder: 'kNy…', required: true, type: 'password' },
  ],
  async resolve(values) {
    const apiKey = requireValue(values, 'apiKey', 'The API key')
    const me = await readJson('https://dev.to/api/users/me', { headers: { 'api-key': apiKey } })
    return [{ providerAccountId: String(me.id), name: me.name || me.username, handle: `@${me.username}` }]
  },
  async publish(values, content) {
    const apiKey = requireValue(values, 'apiKey', 'The API key')
    const title = content.split('\n')[0].slice(0, 120)
    const article = await readJson('https://dev.to/api/articles', {
      method: 'POST',
      headers: { 'api-key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, body_markdown: content, published: true }),
    })
    return { externalId: String(article.id), externalUrl: article.url }
  },
  secretField: 'apiKey',
}

const lemmy: QuickConnector = {
  platform: 'lemmy',
  name: 'Lemmy',
  requirement: 'Your instance, your user name and your password',
  guide: 'Create an account on your Lemmy instance, then use your login to post.',
  docs: 'https://join-lemmy.org',
  steps: [
    'Create an account on your Lemmy instance',
    'Paste the instance, your user name and your password here',
  ],
  fields: [
    { key: 'instance', label: 'Instance', placeholder: 'lemmy.world', required: true },
    { key: 'username', label: 'User name', placeholder: 'you', required: true },
    { key: 'password', label: 'Password', placeholder: 'your password', required: true, type: 'password' },
    { key: 'community', label: 'Community (optional)', placeholder: 'community name', required: false, hint: 'Leave empty to post in your home community' },
  ],
  async resolve(values) {
    const instance = requireValue(values, 'instance', 'The instance')
    const username = requireValue(values, 'username', 'The user name')
    const password = requireValue(values, 'password', 'The password')
    const login = await readJson(`https://${instance}/api/user/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username_or_email: username, password }),
    })
    return [{ providerAccountId: String(login.id ?? username), name: login.username ?? username, handle: `@${login.username ?? username}` }]
  },
  async publish(values, content) {
    const instance = requireValue(values, 'instance', 'The instance')
    const username = requireValue(values, 'username', 'The user name')
    const password = requireValue(values, 'password', 'The password')
    const login = await readJson(`https://${instance}/api/user/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username_or_email: username, password }),
    })
    let communityId = Number(values.community?.trim() || 0)
    if (!communityId) {
      const site = await readJson(`https://${instance}/api/user/site`, {
        headers: { Authorization: `Bearer ${login.jwt}` },
      })
      const ids = site?.my_user?.local_user_view?.local_user?.community_ids
      communityId = Array.isArray(ids) && ids.length ? Number(ids[0]) : 0
    }
    if (!communityId) throw new PublishError('Lemmy needs a community to post to', 'publish_failed')

    const post = await readJson(`https://${instance}/api/post`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${login.jwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ community_id: communityId, name: content.split('\n')[0].slice(0, 120), body: content }),
    })
    return { externalId: String(post.id), externalUrl: post.ap_id }
  },
  secretField: 'password',
}

const hashnode: QuickConnector = {
  platform: 'hashnode',
  name: 'Hashnode',
  requirement: 'A personal access token and your publication',
  guide: 'Open your Hashnode developer settings, create a personal access token and note the id of your publication.',
  docs: 'https://gql-docs.hashnode.com/',
  steps: [
    'Open the developer settings of your Hashnode',
    'Create a personal access token',
    'Paste the token and the id of your publication here',
  ],
  fields: [
    { key: 'accessToken', label: 'Personal access token', placeholder: 'hn_…', required: true, type: 'password' },
    { key: 'publicationId', label: 'Publication id (optional)', placeholder: 'publication id', required: false },
  ],
  async resolve(values) {
    const accessToken = requireValue(values, 'accessToken', 'The personal access token')
    const data = await readJson('https://gql.hashnode.com/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: accessToken },
      body: JSON.stringify({ query: '{ me { id username name } }' }),
    })
    if (data?.errors?.length) throw new PublishError(data.errors[0].message ?? 'Hashnode rejected the token', 'publish_failed')
    const me = data?.data?.me
    if (!me) throw new PublishError('Hashnode did not return an account', 'publish_failed')
    return [{ providerAccountId: String(me.id), name: me.name || me.username, handle: `@${me.username}` }]
  },
  async publish(values, content) {
    const accessToken = requireValue(values, 'accessToken', 'The personal access token')
    const publicationId = values.publicationId?.trim()
    const title = content.split('\n')[0].slice(0, 120)
    const data = await readJson('https://gql.hashnode.com/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: accessToken },
      body: JSON.stringify({
        query: `mutation CreatePublication($title: String!, $content: String!, $publicationId: ID) {
          createPublication(title: $title, contentMarkdown: $content, publicationId: $publicationId) { id slug url }
        }`,
        variables: { title, content, publicationId: publicationId || null },
      }),
    })
    if (data?.errors?.length) throw new PublishError(data.errors[0].message ?? 'Hashnode rejected the post', 'publish_failed')
    const publication = data?.data?.createPublication
    return { externalId: publication?.id, externalUrl: publication?.url }
  },
  secretField: 'accessToken',
}

const dribbble: QuickConnector = {
  platform: 'dribbble',
  name: 'Dribbble',
  requirement: 'An access token and an image',
  guide: 'Register an application on the Dribbble developer portal to get an access token.',
  docs: 'https://developer.dribbble.com/v2/oauth/',
  steps: [
    'Register an application on the Dribbble developer portal',
    'Paste the access token here',
  ],
  fields: [
    { key: 'accessToken', label: 'Access token', placeholder: 'token', required: true, type: 'password' },
  ],
  async resolve(values) {
    const accessToken = requireValue(values, 'accessToken', 'The access token')
    const me = await readJson('https://api.dribbble.com/v2/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    return [{ providerAccountId: String(me.id), name: me.name || me.username, handle: `@${me.username}` }]
  },
  async publish(values, content, media) {
    const accessToken = requireValue(values, 'accessToken', 'The access token')
    const image = media.find((entry) => entry.buffer || entry.url)
    if (!image) throw new PublishError('Dribbble shots need an image', 'unsupported_media')

    const form = new FormData()
    form.append('title', content.split('\n')[0].slice(0, 120))
    form.append('description', content)
    if (image.buffer) {
      form.append('image', new File([image.buffer as unknown as BlobPart], image.filename, { type: image.mimeType }))
    } else if (image.url) {
      form.append('image', image.url)
    }

    const shot = await readJson('https://api.dribbble.com/v2/shots', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: form,
    })
    return { externalId: String(shot.id), externalUrl: shot.html_url }
  },
  secretField: 'accessToken',
}

export interface AccessCheck {
  ok: boolean
  canPost: boolean
  /** What is wrong, in words a person can act on. */
  reason: string
  chatName?: string
}

/**
 * Whether the bot may post in a chat.
 *
 * A bot that can read a public channel is still not a member of it, and
 * posting fails with "bot is not a member of the channel chat". Finding
 * that out before a post is far better than after one.
 */
export async function checkChatAccess(token: string, chatId: string): Promise<AccessCheck> {
  const clean = token.trim().replace(/\s+/g, '')
  const id = normaliseTelegramChat(chatId)

  let me: any
  try {
    me = await readJson(`https://api.telegram.org/bot${clean}/getMe`)
  } catch {
    return { ok: false, canPost: false, reason: 'Telegram rejected the bot token.' }
  }
  if (!me.ok) return { ok: false, canPost: false, reason: 'Telegram rejected the bot token.' }

  const botName = me.result?.username ? `@${me.result.username}` : 'the bot'

  let chat: any
  try {
    chat = await readJson(`https://api.telegram.org/bot${clean}/getChat?chat_id=${encodeURIComponent(id)}`)
  } catch {
    chat = null
  }
  if (!chat?.ok) {
    return { ok: false, canPost: false, reason: `Telegram does not know the chat ${id}.` }
  }

  const chatName = chat.result?.title ?? chat.result?.first_name ?? id
  const botId = String(me.result?.id ?? '')

  if (String(chat.result?.id ?? '') === botId) {
    return {
      ok: false,
      canPost: false,
      reason: `${botName} is the bot itself, and a bot cannot post to itself. Pick a channel or a chat.`,
      chatName,
    }
  }

  let member: any = null
  try {
    member = await readJson(
      `https://api.telegram.org/bot${clean}/getChatMember?chat_id=${encodeURIComponent(id)}&user_id=${encodeURIComponent(botId)}`,
    )
  } catch {
    member = null
  }

  if (!member?.ok) {
    return {
      ok: false,
      canPost: false,
      reason: `${botName} is not a member of "${chatName}". To let it post: open the channel, tap the channel name, choose Administrators, tap Add Administrator and search for ${botName}.`,
      chatName,
    }
  }

  const status = member.result?.status
  if (status !== 'administrator' && status !== 'creator') {
    return {
      ok: false,
      canPost: false,
      reason: `${botName} is only a member of "${chatName}". It needs the administrator right: channel name, Administrators, ${botName}, and keep Post Messages on.`,
      chatName,
    }
  }

  if (member.result?.can_post_messages === false) {
    return {
      ok: false,
      canPost: false,
      reason: `${botName} may not post in "${chatName}". Turn on the right to post messages.`,
      chatName,
    }
  }

  return { ok: true, canPost: true, reason: `${botName} can post in "${chatName}".`, chatName }
}

export interface DiscoveredChat {
  id: string
  /** The numeric chat id, so the bot's own chat can be recognised. */
  numericId: string
  name: string
  username?: string
  type: string
}

/**
 * The chats a bot already knows. Telegram reports them through getUpdates,
 * so a bot that was added to a channel shows up here with its name.
 *
 * Telegram hands out an update once, so the chats of a token are remembered
 * here. Without that, the second press of the button would come back empty
 * and the person would think the bot forgot.
 */
const discoveredChats = new Map<string, DiscoveredChat[]>()

export async function discoverTelegramChats(token: string): Promise<DiscoveredChat[]> {
  const clean = token.trim().replace(/\s+/g, '')
  if (!TELEGRAM_TOKEN_PATTERN.test(clean)) {
    throw new PublishError(
      'That does not look like a bot token. Copy it again from @BotFather, it looks like 123456789:AAH...',
      'publish_failed',
    )
  }

  const known = discoveredChats.get(clean)
  if (known?.length) return known

  let data: any
  try {
    data = await readJson(`https://api.telegram.org/bot${clean}/getUpdates?limit=100`)
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    if (message.includes('Conflict')) {
      throw new PublishError(
        'Another program is reading this bot right now. Stop it, or use a bot that is not in use.',
        'publish_failed',
      )
    }
    throw error
  }
  const updates = Array.isArray(data?.result) ? data.result : []

  const chats = new Map<string, DiscoveredChat>()
  for (const update of updates) {
    const source = update?.channel_post ?? update?.message ?? update?.my_chat_member
    const chat = source?.chat
    if (!chat?.id) continue
    const id = String(chat.id)
    if (chats.has(id)) continue
    chats.set(id, {
      id: chat.username ? `@${chat.username}` : id,
      numericId: id,
      name: chat.title || chat.first_name || chat.username || id,
      username: chat.username ? `@${chat.username}` : undefined,
      type: chat.type,
    })
  }

  // Some updates do not say what kind of chat it is. Telegram knows, so ask.
  for (const chat of chats.values()) {
    if (chat.type) continue
    try {
      const detail = await readJson(`https://api.telegram.org/bot${clean}/getChat?chat_id=${encodeURIComponent(chat.numericId)}`)
      if (detail?.ok && detail.result?.type) chat.type = detail.result.type
    } catch {
      chat.type = 'unknown'
    }
  }
  const result = Array.from(chats.values())
  if (result.length) discoveredChats.set(clean, result)
  return result
}

export const QUICK_CONNECTORS: QuickConnector[] = [
  telegram,
  discord,
  bluesky,
  mastodon,
  wordpress,
  devto,
  lemmy,
  hashnode,
  dribbble,
]

const QUICK_BY_PLATFORM = new Map(QUICK_CONNECTORS.map((connector) => [connector.platform, connector]))

export function getQuickConnector(platform: string): QuickConnector | undefined {
  return QUICK_BY_PLATFORM.get(platform)
}

export function isQuickConnector(platform: string): boolean {
  return QUICK_BY_PLATFORM.has(platform)
}
