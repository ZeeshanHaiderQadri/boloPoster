import { getProvider, providerEnvVars, PROVIDER_IDS } from '../../lib/oauth/providers'

export interface PlatformDefinition {
  id: string
  name: string
  mark: string
  accent: string
  tier: number
  description: string
  limits: string
  scopes: string[]
  envVars: string[]
}

const platform = (
  id: string,
  name: string,
  mark: string,
  accent: string,
  tier: number,
  description: string,
  limits: string,
  envVars: string[] = [],
  scopes: string[] = [],
): PlatformDefinition => ({ id, name, mark, accent, tier, description, limits, envVars, scopes })

const BASE_CATALOG: PlatformDefinition[] = [
  platform('x', 'X / Twitter', 'X', '#1d9bf0', 1, 'Posts, threads, images, videos, polls, and Spaces.', '280 characters · 4 images · 2m 20s video', ['X_API_KEY', 'X_API_SECRET', 'X_REDIRECT_URI'], ['tweet.read', 'tweet.write', 'users.read', 'offline.access']),
  platform('instagram', 'Instagram', 'IG', '#dd2a7b', 1, 'Feed posts, reels, stories, carousels, and guides.', '2,200 characters · 10 media · 90s reel', ['INSTAGRAM_CLIENT_ID', 'INSTAGRAM_CLIENT_SECRET', 'INSTAGRAM_REDIRECT_URI'], ['instagram_basic', 'instagram_content_publish', 'pages_show_list']),
  platform('linkedin', 'LinkedIn', 'in', '#0a66c2', 1, 'Posts, articles, images, videos, documents, and newsletters.', '3,000 characters · 9 images · 10min video', ['LINKEDIN_CLIENT_ID', 'LINKEDIN_CLIENT_SECRET', 'LINKEDIN_REDIRECT_URI'], ['r_liteprofile', 'r_emailaddress', 'w_member_social']),
  platform('threads', 'Threads', '@', '#888888', 1, 'Text posts, images, videos, links, and mentions.', '500 characters · 10 media · 5min video', ['THREADS_CLIENT_ID', 'THREADS_CLIENT_SECRET', 'THREADS_REDIRECT_URI'], ['threads_basic', 'threads_content_publish']),
  platform('tiktok', 'TikTok', 'TT', '#00f2ea', 1, 'Videos, photo posts, and live streaming.', '2,200 characters · 10min video · 35 photos', ['TIKTOK_CLIENT_ID', 'TIKTOK_CLIENT_SECRET', 'TIKTOK_REDIRECT_URI'], ['user.info.basic', 'video.publish', 'video.upload']),
  platform('youtube', 'YouTube', 'YT', '#ff0000', 1, 'Videos, shorts, community posts, and live streams.', '5,000 characters · 12hr video', ['YOUTUBE_CLIENT_ID', 'YOUTUBE_CLIENT_SECRET', 'YOUTUBE_REDIRECT_URI'], ['youtube.upload', 'youtube']),
  platform('facebook', 'Facebook', 'f', '#1877f2', 1, 'Posts, stories, reels, live video, and events.', '63,206 characters · 10 media', ['FACEBOOK_CLIENT_ID', 'FACEBOOK_CLIENT_SECRET', 'FACEBOOK_REDIRECT_URI'], ['pages_manage_posts', 'pages_read_engagement']),
  platform('pinterest', 'Pinterest', 'P', '#e60023', 1, 'Pins, boards, idea pins, and video pins.', '500 characters · 10 images', ['PINTEREST_CLIENT_ID', 'PINTEREST_CLIENT_SECRET', 'PINTEREST_REDIRECT_URI'], ['pins:read', 'pins:write']),
  platform('reddit', 'Reddit', 'R', '#ff4500', 1, 'Posts, comments, crossposts, and polls.', '40,000 characters · 20 images', ['REDDIT_CLIENT_ID', 'REDDIT_CLIENT_SECRET', 'REDDIT_REDIRECT_URI'], ['identity', 'read', 'submit', 'vote']),
  platform('whatsapp', 'WhatsApp', 'WA', '#25d366', 1, 'Business messages, catalogs, and status updates.', 'Provider-approved message templates', ['WHATSAPP_CLIENT_ID', 'WHATSAPP_CLIENT_SECRET', 'WHATSAPP_REDIRECT_URI']),

  platform('snapchat', 'Snapchat', 'SC', '#fffc00', 2, 'Snaps, stories, spotlights, and AR lenses.', '250 characters · 60s video', ['SNAPCHAT_CLIENT_ID', 'SNAPCHAT_CLIENT_SECRET']),
  platform('twitch', 'Twitch', 'TW', '#9146ff', 2, 'Streams, highlights, clips, and raids.', 'Unlimited · up to 1080p60', ['TWITCH_CLIENT_ID', 'TWITCH_CLIENT_SECRET']),
  platform('kick', 'Kick', 'K', '#53fc18', 2, 'Live streams, clips, and channel updates.', 'Up to 1080p60', ['KICK_CLIENT_ID', 'KICK_CLIENT_SECRET']),
  platform('spotify', 'Spotify', 'SP', '#1db954', 2, 'Podcasts, playlists, and artist updates.', 'Provider-approved audio', ['SPOTIFY_CLIENT_ID', 'SPOTIFY_CLIENT_SECRET']),
  platform('soundcloud', 'SoundCloud', 'SC', '#ff5500', 2, 'Tracks, playlists, and artist reposts.', 'Provider-approved audio', ['SOUNDCLOUD_CLIENT_ID', 'SOUNDCLOUD_CLIENT_SECRET']),
  platform('audiomack', 'Audiomack', 'AM', '#ffb800', 2, 'Music, mixes, and playlists.', 'Provider-approved audio', ['AUDIOMACK_CLIENT_ID', 'AUDIOMACK_CLIENT_SECRET']),
  platform('bandcamp', 'Bandcamp', 'BC', '#629aa9', 2, 'Music, albums, and artist updates.', 'Provider-approved audio', ['BANDCAMP_CLIENT_ID', 'BANDCAMP_CLIENT_SECRET']),
  platform('mixcloud', 'Mixcloud', 'MC', '#314359', 2, 'DJ mixes, shows, and playlists.', 'Provider-approved audio', ['MIXCLOUD_CLIENT_ID', 'MIXCLOUD_CLIENT_SECRET']),
  platform('vimeo', 'Vimeo', 'V', '#1ab7ea', 2, 'Videos, showcases, and live events.', 'Provider-approved video', ['VIMEO_CLIENT_ID', 'VIMEO_CLIENT_SECRET']),
  platform('dailymotion', 'Dailymotion', 'DM', '#0066dc', 2, 'Videos, playlists, and channels.', 'Provider-approved video', ['DAILYMOTION_CLIENT_ID', 'DAILYMOTION_CLIENT_SECRET']),
  platform('rumble', 'Rumble', 'RB', '#85c742', 2, 'Videos, livestreams, and channels.', 'Provider-approved video', ['RUMBLE_CLIENT_ID', 'RUMBLE_CLIENT_SECRET']),
  platform('loom', 'Loom', 'LO', '#625df5', 2, 'Video messages and shareable recordings.', 'Provider-approved video', ['LOOM_CLIENT_ID', 'LOOM_CLIENT_SECRET']),

  platform('medium', 'Medium', 'M', '#ffffff', 3, 'Articles, series, publications, and newsletters.', 'Unlimited · 10 images', ['MEDIUM_CLIENT_ID', 'MEDIUM_CLIENT_SECRET']),
  platform('substack', 'Substack', 'S', '#ff6719', 3, 'Posts, newsletters, podcasts, and threads.', 'Unlimited · audio · video', ['SUBSTACK_CLIENT_ID', 'SUBSTACK_CLIENT_SECRET']),
  platform('ghost', 'Ghost', 'G', '#f8f8f8', 3, 'Posts, pages, newsletters, and memberships.', 'Unlimited · markdown', ['GHOST_CLIENT_ID', 'GHOST_CLIENT_SECRET']),
  platform('devto', 'DEV.to', 'DV', '#0a0a0a', 3, 'Articles, series, reactions, and discussions.', 'Unlimited · markdown', ['DEVTO_CLIENT_ID', 'DEVTO_CLIENT_SECRET']),
  platform('hashnode', 'Hashnode', 'HN', '#2962ff', 3, 'Articles, newsletters, podcasts, and domains.', 'Unlimited · markdown', ['HASHNODE_CLIENT_ID', 'HASHNODE_CLIENT_SECRET']),
  platform('stackoverflow', 'Stack Overflow', 'SO', '#f58025', 3, 'Questions, answers, edits, and comments.', '30,000 characters · code blocks', ['STACKOVERFLOW_CLIENT_ID', 'STACKOVERFLOW_CLIENT_SECRET']),
  platform('github', 'GitHub', 'GH', '#ffffff', 3, 'Issues, pull requests, releases, and discussions.', 'Unlimited · markdown · 100MB files', ['GITHUB_ID', 'GITHUB_SECRET']),
  platform('gitlab', 'GitLab', 'GL', '#fc6d26', 3, 'Issues, merge requests, snippets, and projects.', 'Unlimited · markdown', ['GITLAB_CLIENT_ID', 'GITLAB_CLIENT_SECRET']),
  platform('dribbble', 'Dribbble', 'DR', '#ea4c89', 3, 'Shots, collections, and designer updates.', 'Images and video', ['DRIBBBLE_CLIENT_ID', 'DRIBBBLE_CLIENT_SECRET']),
  platform('behance', 'Behance', 'BE', '#0057ff', 3, 'Projects, galleries, and creative updates.', 'Images and video', ['BEHANCE_CLIENT_ID', 'BEHANCE_CLIENT_SECRET']),
  platform('notion', 'Notion', 'N', '#ffffff', 3, 'Pages, databases, and workspace content.', 'Provider-approved blocks', ['NOTION_CLIENT_ID', 'NOTION_CLIENT_SECRET']),
  platform('quora', 'Quora', 'Q', '#b92b27', 3, 'Answers, posts, questions, and spaces.', 'Provider-approved posts', ['QUORA_CLIENT_ID', 'QUORA_CLIENT_SECRET']),

  platform('discord', 'Discord', 'DC', '#5865f2', 4, 'Server messages, channels, and community posts.', '2,000 characters · attachments', ['DISCORD_CLIENT_ID', 'DISCORD_CLIENT_SECRET']),
  platform('telegram', 'Telegram', 'TG', '#229ed9', 4, 'Channel posts, messages, and media groups.', '4,096 characters · 10 media', ['TELEGRAM_CLIENT_ID', 'TELEGRAM_CLIENT_SECRET']),
  platform('signal', 'Signal', 'SG', '#3a76f0', 4, 'Private messages and group updates.', 'Provider-approved messages', ['SIGNAL_CLIENT_ID', 'SIGNAL_CLIENT_SECRET']),
  platform('matrix', 'Matrix', 'MX', '#ffffff', 4, 'Rooms, messages, and federated communities.', 'Provider-approved messages', ['MATRIX_CLIENT_ID', 'MATRIX_CLIENT_SECRET']),
  platform('slack', 'Slack', 'SL', '#4a154b', 4, 'Channel messages, canvases, and workflow posts.', '40,000 characters · attachments', ['SLACK_CLIENT_ID', 'SLACK_CLIENT_SECRET']),
  platform('mattermost', 'Mattermost', 'MM', '#1976d2', 4, 'Team channels, messages, and playbooks.', 'Provider-approved messages', ['MATTERMOST_CLIENT_ID', 'MATTERMOST_CLIENT_SECRET']),
  platform('mastodon', 'Mastodon', 'MA', '#6364ff', 4, 'Toots, boosts, polls, lists, and filters.', '500 characters · 4 media', ['MASTODON_CLIENT_ID', 'MASTODON_CLIENT_SECRET']),
  platform('bluesky', 'Bluesky', 'BS', '#0085ff', 4, 'Posts, replies, quotes, follows, and labels.', '300 characters · 4 images', ['BLUESKY_CLIENT_ID', 'BLUESKY_CLIENT_SECRET']),
  platform('nostr', 'Nostr', 'NS', '#7c3aed', 4, 'Notes, relays, zaps, and communities.', 'Unlimited · decentralized', ['NOSTR_CLIENT_ID', 'NOSTR_CLIENT_SECRET']),
  platform('lemmy', 'Lemmy', 'LM', '#14854f', 5, 'Posts, communities, and federated discussion.', 'Unlimited · markdown', ['LEMMY_CLIENT_ID', 'LEMMY_CLIENT_SECRET']),
  platform('lens', 'Lens', 'LE', '#abfe2c', 4, 'Decentralized posts, mirrors, and publications.', 'Provider-approved content', ['LENS_CLIENT_ID', 'LENS_CLIENT_SECRET']),
  platform('minds', 'Minds', 'MI', '#fed12f', 4, 'Posts, channels, groups, and boosts.', 'Provider-approved content', ['MINDS_CLIENT_ID', 'MINDS_CLIENT_SECRET']),
  platform('tumblr', 'Tumblr', 'TU', '#36465d', 4, 'Posts, blogs, reblogs, and multimedia.', 'Provider-approved content', ['TUMBLR_CLIENT_ID', 'TUMBLR_CLIENT_SECRET']),
  platform('weibo', 'Weibo', 'WB', '#e6162d', 4, 'Posts, reposts, topics, and multimedia.', 'Provider-approved content', ['WEIBO_CLIENT_ID', 'WEIBO_CLIENT_SECRET']),

  platform('bilibili', 'Bilibili', 'BL', '#00a1d6', 5, 'Videos, articles, dynamics, and live streams.', 'Provider-approved content', ['BILIBILI_CLIENT_ID', 'BILIBILI_CLIENT_SECRET']),
  platform('xiaohongshu', 'Xiaohongshu / RED', 'RED', '#ff2442', 5, 'Notes, images, video, and product discovery.', 'Provider-approved content', ['XIAOHONGSHU_CLIENT_ID', 'XIAOHONGSHU_CLIENT_SECRET']),
  platform('vkontakte', 'VKontakte', 'VK', '#0077ff', 5, 'Posts, communities, photos, and videos.', 'Provider-approved content', ['VKONTAKTE_CLIENT_ID', 'VKONTAKTE_CLIENT_SECRET']),
  platform('odnoklassniki', 'Odnoklassniki', 'OK', '#ee8208', 5, 'Posts, communities, photos, and videos.', 'Provider-approved content', ['ODNOKLASSNIKI_CLIENT_ID', 'ODNOKLASSNIKI_CLIENT_SECRET']),
  platform('xing', 'XING', 'XI', '#006567', 5, 'Professional posts, jobs, and events.', 'Provider-approved content', ['XING_CLIENT_ID', 'XING_CLIENT_SECRET']),
  platform('meetup', 'Meetup', 'ME', '#f64060', 5, 'Events, groups, and community updates.', 'Provider-approved events', ['MEETUP_CLIENT_ID', 'MEETUP_CLIENT_SECRET']),
  platform('eventbrite', 'Eventbrite', 'EB', '#f05537', 5, 'Events, tickets, and organizer updates.', 'Provider-approved events', ['EVENTBRITE_CLIENT_ID', 'EVENTBRITE_CLIENT_SECRET']),
  platform('line', 'LINE', 'LN', '#06c755', 5, 'Official account posts, messages, and rich content.', 'Provider-approved messages', ['LINE_CLIENT_ID', 'LINE_CLIENT_SECRET']),
  platform('kakao', 'Kakao', 'KK', '#fee500', 5, 'Channels, messages, and social posts.', 'Provider-approved content', ['KAKAO_CLIENT_ID', 'KAKAO_CLIENT_SECRET']),
  platform('zalo', 'Zalo', 'ZA', '#0068ff', 5, 'Official accounts, posts, and messages.', 'Provider-approved content', ['ZALO_CLIENT_ID', 'ZALO_CLIENT_SECRET']),
  platform('flickr', 'Flickr', 'FL', '#ff0084', 5, 'Photos, albums, groups, and favorites.', 'Provider-approved images', ['FLICKR_CLIENT_ID', 'FLICKR_CLIENT_SECRET']),
  platform('500px', '500px', '5P', '#34bf49', 5, 'Photography, collections, and community updates.', 'Provider-approved images', ['FIVEPX_CLIENT_ID', 'FIVEPX_CLIENT_SECRET']),

  platform('shopify', 'Shopify', 'SH', '#95bf47', 6, 'Products, collections, and store updates.', 'Provider-approved commerce content', ['SHOPIFY_CLIENT_ID', 'SHOPIFY_CLIENT_SECRET']),
  platform('etsy', 'Etsy', 'ET', '#f1641e', 6, 'Listings, shop updates, and collections.', 'Provider-approved commerce content', ['ETSY_CLIENT_ID', 'ETSY_CLIENT_SECRET']),
  platform('wordpress', 'WordPress.com', 'WP', '#21759b', 6, 'Blog posts, pages, and media.', 'Unlimited · markdown', ['WORDPRESS_CLIENT_ID', 'WORDPRESS_CLIENT_SECRET']),
  platform('blogger', 'Blogger', 'BL', '#ff8c00', 6, 'Blog posts, pages, and labels.', 'Unlimited · HTML', ['BLOGGER_CLIENT_ID', 'BLOGGER_CLIENT_SECRET']),
  platform('writeas', 'Write.as', 'WR', '#ffffff', 6, 'Long-form posts and publications.', 'Unlimited · markdown', ['WRITEAS_CLIENT_ID', 'WRITEAS_CLIENT_SECRET']),
  platform('mirror', 'Mirror', 'MR', '#ffffff', 6, 'Decentralized publishing and collected posts.', 'Provider-approved content', ['MIRROR_CLIENT_ID', 'MIRROR_CLIENT_SECRET']),
  platform('patreon', 'Patreon', 'PA', '#ff424d', 6, 'Member posts, updates, and exclusive media.', 'Provider-approved content', ['PATREON_CLIENT_ID', 'PATREON_CLIENT_SECRET']),
  platform('linktree', 'Linktree', 'LT', '#39e09b', 6, 'Profile links, announcements, and social discovery.', 'Provider-approved content', ['LINKTREE_CLIENT_ID', 'LINKTREE_CLIENT_SECRET']),
  platform('clubhouse', 'Clubhouse', 'CH', '#f1eb9c', 6, 'Rooms, events, and audio discussions.', 'Provider-approved events', ['CLUBHOUSE_CLIENT_ID', 'CLUBHOUSE_CLIENT_SECRET']),
  platform('myspace', 'Myspace', 'MS', '#003bbc', 6, 'Posts, music, photos, and profile updates.', 'Provider-approved content', ['MYSPACE_CLIENT_ID', 'MYSPACE_CLIENT_SECRET']),
]

export const TIER_LABELS: Record<number, string> = {
  1: 'Major platforms',
  2: 'Video, audio & live',
  3: 'Professional & creative',
  4: 'Community & messaging',
  5: 'Regional & discovery',
  6: 'Publishing & commerce',
}

/**
 * The catalog is the single list of platforms the dashboard renders. For
 * platforms with a live OAuth adapter the credentials and scopes come from
 * the provider registry so the UI can never drift from the server.
 */
export const PLATFORM_CATALOG: PlatformDefinition[] = BASE_CATALOG.map((definition) => {
  const provider = getProvider(definition.id)
  if (!provider) return definition
  return { ...definition, envVars: providerEnvVars(provider), scopes: provider.scopes }
})

export const OAUTH_PLATFORM_IDS: ReadonlySet<string> = new Set(PROVIDER_IDS)

