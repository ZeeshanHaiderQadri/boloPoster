import { QUICK_CONNECTORS } from '../connectors/quick'
import { getProvider } from '../oauth/providers'
import { providerFetch } from './http'
import { resolveInstagramToken } from './instagram'
import { isVideo, requireBinaryMedia, requirePublicMedia } from './media'
import {
  PublishError,
  type PublishAccount,
  type PublishAdapter,
  type PublishResult,
  type ResolvedPublishRequest,
} from './types'

const GRAPH = 'https://graph.facebook.com/v18.0'

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function requireContent(request: ResolvedPublishRequest, platform: string): string {
  const content = request.content.trim()
  if (!content) throw new PublishError(`${platform} needs text to publish.`, 'invalid_content')
  return content
}

const x: PublishAdapter = async (account, request): Promise<PublishResult> => {
  const content = requireContent(request, 'X')
  if (request.media.length) {
    throw new PublishError(
      'X only accepts media through its legacy upload endpoint, which this connector does not use yet. Publish text for now.',
      'unsupported_media',
    )
  }

  const { data } = await providerFetch<{ data?: { id?: string } }>('https://api.x.com/2/tweets', {
    platform: 'X',
    method: 'POST',
    token: account.accessToken,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: content }),
  })

  const id = data.data?.id
  if (!id) throw new PublishError('X did not return a post id.', 'publish_failed')
  const handle = account.accountHandle?.replace(/^@/, '')
  return {
    externalId: id,
    externalUrl: handle ? `https://x.com/${handle}/status/${id}` : `https://x.com/i/web/status/${id}`,
  }
}

const linkedin: PublishAdapter = async (account, request): Promise<PublishResult> => {
  const content = requireContent(request, 'LinkedIn')
  if (request.media.length) {
    throw new PublishError('LinkedIn publishing in this connector is text only.', 'unsupported_media')
  }

  const response = await providerFetch('https://api.linkedin.com/v2/ugcPosts', {
    platform: 'LinkedIn',
    method: 'POST',
    token: account.accessToken,
    headers: { 'Content-Type': 'application/json', 'X-Restli-Protocol-Version': '2.0.0' },
    body: JSON.stringify({
      author: `urn:li:person:${account.providerAccountId}`,
      lifecycleState: 'PUBLISHED',
      specificContent: {
        'com.linkedin.ugc.ShareContent': {
          shareCommentary: { text: content },
          shareMediaCategory: 'NONE',
        },
      },
      visibility: { 'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC' },
    }),
  })

  const shareId = response.headers.get('x-restli-id')?.split(':').pop()
  return {
    externalId: shareId,
    externalUrl: shareId ? `https://www.linkedin.com/feed/update/urn:li:share:${shareId}` : undefined,
  }
}

const threads: PublishAdapter = async (account, request): Promise<PublishResult> => {
  const content = request.content.trim()
  const media = request.media[0]
  if (media && !media.url) {
    throw new PublishError('Threads fetches media from a public URL.', 'unsupported_media')
  }

  const mediaType = media ? (isVideo(media) ? 'VIDEO' : 'IMAGE') : 'TEXT'
  const creation = await providerFetch<{ id?: string }>(
    `https://graph.threads.net/v1.0/${encodeURIComponent(account.providerAccountId)}/threads`,
    {
      platform: 'Threads',
      method: 'POST',
      token: account.accessToken,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        media_type: mediaType,
        ...(content ? { text: content } : {}),
        ...(media ? { [mediaType === 'VIDEO' ? 'video_url' : 'image_url']: media.url } : {}),
      }),
    },
  )

  const creationId = creation.data.id
  if (!creationId) throw new PublishError('Threads did not return a media container.', 'publish_failed')

  if (mediaType === 'VIDEO') {
    await waitForThreadsContainer(account, creationId)
  }

  const published = await providerFetch<{ id?: string }>(
    `https://graph.threads.net/v1.0/${encodeURIComponent(account.providerAccountId)}/threads_publish`,
    {
      platform: 'Threads',
      method: 'POST',
      token: account.accessToken,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ creation_id: creationId }),
    },
  )

  const id = published.data.id
  const handle = account.accountHandle?.replace(/^@/, '')
  return {
    externalId: id,
    externalUrl: id && handle ? `https://www.threads.net/t/${handle}/${id}` : undefined,
  }
}

/** A video container has to finish processing before it can be published. */
async function waitForThreadsContainer(account: PublishAccount, creationId: string): Promise<void> {
  for (let attempt = 0; attempt < 15; attempt += 1) {
    await sleep(2000)
    const { data } = await providerFetch<{ status_code?: string }>(
      `https://graph.threads.net/v1.0/${encodeURIComponent(creationId)}?fields=status_code`,
      { platform: 'Threads', token: account.accessToken },
    )
    if (data.status_code === 'FINISHED') return
    if (data.status_code === 'ERROR' || data.status_code === 'EXPIRED') {
      throw new PublishError(`Threads could not process the video (${data.status_code}).`, 'publish_failed')
    }
  }
  throw new PublishError('Threads did not finish processing the video in time.', 'publish_failed')
}

const facebook: PublishAdapter = async (account, request): Promise<PublishResult> => {
  const pageId = account.pageId ?? account.providerAccountId
  const content = request.content.trim()
  const media = request.media[0]

  let endpoint: string
  let body: Record<string, unknown>

  if (media) {
    const mediaUrl = requirePublicMedia(request.media, 'Facebook')
    if (isVideo(media)) {
      endpoint = `${GRAPH}/${encodeURIComponent(pageId)}/videos`
      body = { file_url: mediaUrl, description: content }
    } else {
      endpoint = `${GRAPH}/${encodeURIComponent(pageId)}/photos`
      body = { url: mediaUrl, caption: content }
    }
  } else {
    if (!content) throw new PublishError('Facebook needs text to publish.', 'invalid_content')
    endpoint = `${GRAPH}/${encodeURIComponent(pageId)}/feed`
    body = { message: content }
  }

  const { data } = await providerFetch<{ id?: string }>(endpoint, {
    platform: 'Facebook',
    method: 'POST',
    token: account.accessToken,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

  const id = data.id
  return { externalId: id, externalUrl: id ? `https://www.facebook.com/${pageId}/posts/${id}` : undefined }
}

/**
 * Instagram publishing runs on the Instagram Graph API and expects an
 * Instagram scoped token. The stored credential is the Page token, so the
 * scoped token is requested first and the stored one is used as a fallback.
 */
const instagram: PublishAdapter = async (account, request): Promise<PublishResult> => {
  const media = request.media[0]
  if (!media) throw new PublishError('Instagram posts need an image or a video.', 'invalid_content')
  const mediaUrl = requirePublicMedia(request.media, 'Instagram')
  const token = await resolveInstagramToken(account)
  const video = isVideo(media)

  const creation = await providerFetch<{ id?: string }>(
    `${GRAPH}/${encodeURIComponent(account.providerAccountId)}/media`,
    {
      platform: 'Instagram',
      method: 'POST',
      token,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        video
          ? { video_url: mediaUrl, caption: request.content }
          : { image_url: mediaUrl, caption: request.content },
      ),
    },
  )

  const creationId = creation.data.id
  if (!creationId) throw new PublishError('Instagram did not return a media container.', 'publish_failed')

  const published = await providerFetch<{ id?: string }>(
    `${GRAPH}/${encodeURIComponent(account.providerAccountId)}/media_publish`,
    {
      platform: 'Instagram',
      method: 'POST',
      token,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ creation_id: creationId }),
    },
  )

  const id = published.data.id
  const handle = account.accountHandle?.replace(/^@/, '')
  return {
    externalId: id,
    externalUrl: id && handle ? `https://www.instagram.com/p/${handle}/${id}` : undefined,
  }
}

const tiktok: PublishAdapter = async (account, request): Promise<PublishResult> => {
  const media = request.media[0]
  if (!media) throw new PublishError('TikTok posts need a video.', 'invalid_content')
  const videoUrl = requirePublicMedia(request.media, 'TikTok')
  const title = request.content.trim() || 'Untitled'

  const initiated = await providerFetch<{ data?: { publish_id?: string } }>(
    'https://open.tiktokapis.com/v2/post/publish/video/init/',
    {
      platform: 'TikTok',
      method: 'POST',
      token: account.accessToken,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        post_info: {
          title: title.slice(0, 2200),
          privacy_level: 'PUBLIC_TO_EVERYONE',
          disable_duet: false,
          disable_comment: false,
          disable_stitch: false,
        },
        source_info: { source: 'PULL_FROM_URL', video_url: videoUrl },
      }),
    },
  )

  const publishId = initiated.data?.data?.publish_id
  if (!publishId) throw new PublishError('TikTok did not accept the upload.', 'publish_failed')

  // The id of the published video is what the numbers of the post are read
  // with later, so it is picked up here rather than guessed from the link.
  let videoId: string | null = null
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await sleep(1500)
    const { data } = await providerFetch<{
      data?: { status?: string; publicaly_available_post_id?: string[] }
    }>(
      'https://open.tiktokapis.com/v2/post/publish/status/fetch/',
      {
        platform: 'TikTok',
        method: 'POST',
        token: account.accessToken,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ publish_id: publishId }),
      },
    )
    const status = data.data?.status
    const postId = data.data?.publicaly_available_post_id?.[0]
    if (postId) videoId = postId

    if (status === 'PUBLISH_COMPLETE' && videoId) {
      const handle = account.accountHandle?.replace(/^@/, '')
      return {
        externalId: videoId,
        externalUrl: handle ? `https://www.tiktok.com/@${handle}/video/${videoId}` : undefined,
      }
    }
    if (status === 'FAILED') throw new PublishError('TikTok could not publish this video.', 'publish_failed')
  }

  return { externalId: videoId ?? publishId }
}

const youtube: PublishAdapter = async (account, request): Promise<PublishResult> => {
  const media = requireBinaryMedia(request.media, 'YouTube')
  const description = request.content.trim()
  const title = (description.split('\n')[0] || 'Untitled').slice(0, 100)

  const form = new FormData()
  form.append('metadata', JSON.stringify({
    snippet: { title, description, categoryId: '22' },
    status: { privacyStatus: 'public', selfDeclaredMadeForKids: false },
  }))
  form.append('video', new File([media.buffer as unknown as BlobPart], media.filename, { type: media.mimeType }))

  const { data } = await providerFetch<{ id?: string }>(
    'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=multipart&part=snippet,status',
    {
      platform: 'YouTube',
      method: 'POST',
      token: account.accessToken,
      body: form,
    },
  )

  if (!data.id) throw new PublishError('YouTube did not return a video id.', 'publish_failed')
  return { externalId: data.id, externalUrl: `https://www.youtube.com/watch?v=${data.id}` }
}

const pinterest: PublishAdapter = async (account, request): Promise<PublishResult> => {
  const media = requirePublicMedia(request.media, 'Pinterest')
  const video = isVideo(request.media[0])

  const boards = await providerFetch<{ items?: { id?: string }[] }>('https://api.pinterest.com/v5/boards', {
    platform: 'Pinterest',
    token: account.accessToken,
  })
  const boardId = boards.data?.items?.[0]?.id
  if (!boardId) throw new PublishError('This Pinterest account has no board to post to.', 'publish_failed')

  const description = request.content.trim()
  const title = (description.split('\n')[0] || 'Untitled').slice(0, 100)

  const { data } = await providerFetch<{ id?: string }>('https://api.pinterest.com/v5/pins', {
    platform: 'Pinterest',
    method: 'POST',
    token: account.accessToken,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      board_id: boardId,
      title,
      description,
      media_source: video
        ? { source_type: 'video_url', url: media }
        : { source_type: 'image_url', url: media },
    }),
  })

  return { externalId: data.id, externalUrl: data.id ? `https://www.pinterest.com/pin/${data.id}` : undefined }
}

const reddit: PublishAdapter = async (account, request): Promise<PublishResult> => {
  const content = requireContent(request, 'Reddit')
  const body = new URLSearchParams({
    kind: 'self',
    text: content,
    title: (content.split('\n')[0] || content).slice(0, 300),
  })

  const { data } = await providerFetch<{
    json?: { errors?: unknown[]; data?: { id?: string; url?: string } }
  }>('https://oauth.reddit.com/api/submit', {
    platform: 'Reddit',
    method: 'POST',
    token: account.accessToken,
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': getProvider('reddit')?.userAgent ?? 'bolo-poster:local:1.0',
    },
    body: body.toString(),
  })

  if (Array.isArray(data.json?.errors) && data.json.errors.length) {
    throw new PublishError('Reddit rejected this post.', 'publish_failed')
  }

  return { externalId: data.json?.data?.id, externalUrl: data.json?.data?.url }
}

export const PUBLISH_ADAPTERS: Record<string, PublishAdapter> = {
  x,
  instagram,
  facebook,
  linkedin,
  threads,
  tiktok,
  youtube,
  pinterest,
  reddit,
}

/**
 * The platforms that are connected with a credential instead of a redirect
 * publish through the connector that verifies it.
 */
for (const connector of QUICK_CONNECTORS) {
  PUBLISH_ADAPTERS[connector.platform] = async (account, request) => {
    // A picture is never left out quietly. If the platform cannot take it,
    // the post fails and says why, rather than going out as text only and
    // being reported as published.
    if (request.media.length && connector.media === 'none') {
      throw new PublishError(
        `${connector.name} posts text only, so the picture was left out. Remove the picture from this post, or publish it to a platform that takes one.`,
        'unsupported_media',
      )
    }
    if (request.media.length && connector.media === 'url' && !request.media.some((entry) => entry.url)) {
      throw new PublishError(
        `${connector.name} fetches the picture from a public address. Attach a link to the picture instead of a file from the library.`,
        'unsupported_media',
      )
    }
    if (request.media.length && connector.media === 'bytes' && !request.media.some((entry) => entry.buffer)) {
      throw new PublishError(
        `${connector.name} needs the file itself, not a link. Upload the picture to the library and publish again.`,
        'unsupported_media',
      )
    }

    const values: Record<string, string> = { ...account.config }
    values[connector.secretField] = account.accessToken
    if (connector.idField) values[connector.idField] = account.providerAccountId
    return connector.publish(values, request.content, request.media)
  }
}

export function getPublishAdapter(provider: string): PublishAdapter | undefined {
  return PUBLISH_ADAPTERS[provider]
}
