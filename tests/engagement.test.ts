import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ENGAGEMENT_FETCHERS } from '../lib/engagement/fetchers'
import {
  hasMetrics,
  mergeMetrics,
  parseBlueskyPost,
  parseDevArticle,
  parseFacebookPost,
  parseHashnodePost,
  parseInsights,
  parseLemmyPost,
  parseMastodonStatus,
  parsePinAnalytics,
  parseRedditInfo,
  parseSocialActions,
  parseTikTokVideos,
  parseTweetMetrics,
  parseYouTubeStatistics,
  toCount,
} from '../lib/engagement/parse'

describe('reading the numbers', () => {
  it('reads a number that came as a number or as a string', () => {
    assert.equal(toCount(12), 12)
    assert.equal(toCount('34'), 34)
    assert.equal(toCount(0), 0)
  })

  it('does not turn a missing number into a zero', () => {
    assert.equal(toCount(undefined), undefined)
    assert.equal(toCount(null), undefined)
    assert.equal(toCount(''), undefined)
    assert.equal(toCount('many'), undefined)
  })

  it('never counts below zero', () => {
    assert.equal(toCount(-5), 0)
  })
})

describe('x', () => {
  it('reads the counters of a post', () => {
    const metrics = parseTweetMetrics({
      data: {
        public_metrics: {
          like_count: 234,
          reply_count: 12,
          retweet_count: 50,
          quote_count: 5,
          impression_count: 5432,
        },
      },
    })
    assert.equal(metrics.likes, 234)
    assert.equal(metrics.comments, 12)
    assert.equal(metrics.shares, 55)
    assert.equal(metrics.views, 5432)
  })

  it('has nothing to say about a post without counters', () => {
    assert.deepEqual(parseTweetMetrics({ data: {} }), {})
  })
})

describe('youtube', () => {
  it('reads the statistics of a video', () => {
    const metrics = parseYouTubeStatistics({
      items: [{ statistics: { viewCount: '1200', likeCount: '85', commentCount: '9' } }],
    })
    assert.equal(metrics.views, 1200)
    assert.equal(metrics.likes, 85)
    assert.equal(metrics.comments, 9)
  })
})

describe('pinterest', () => {
  it('reads the lifetime numbers of a pin', () => {
    const metrics = parsePinAnalytics({
      pin_metrics: { all_time: { reaction: 10, comment: 2, impression: 340 } },
    })
    assert.equal(metrics.likes, 10)
    assert.equal(metrics.comments, 2)
    assert.equal(metrics.views, 340)
  })
})

describe('reddit', () => {
  it('reads the counters of a submission', () => {
    const metrics = parseRedditInfo({ data: [{ ups: 42, num_comments: 7 }] })
    assert.equal(metrics.likes, 42)
    assert.equal(metrics.comments, 7)
  })
})

describe('linkedin', () => {
  it('reads the reactions and the comments of a share', () => {
    const metrics = parseSocialActions({
      likesSummary: { totalLikes: 226, aggregatedTotalLikes: 226 },
      commentsSummary: { totalFirstLevelComments: 4, aggregatedTotalComments: 11 },
    })
    assert.equal(metrics.likes, 226)
    assert.equal(metrics.comments, 11)
  })
})

describe('tiktok', () => {
  it('reads the counters of a video', () => {
    const metrics = parseTikTokVideos({
      data: { videos: [{ like_count: 23, comment_count: 3, share_count: 1, view_count: 356 }] },
    })
    assert.equal(metrics.likes, 23)
    assert.equal(metrics.comments, 3)
    assert.equal(metrics.shares, 1)
    assert.equal(metrics.views, 356)
  })
})

describe('bluesky', () => {
  it('reads the counters of a post', () => {
    const metrics = parseBlueskyPost({
      posts: [{ likeCount: 12, replyCount: 3, repostCount: 2, quoteCount: 1, embed: { views: 90 } }],
    })
    assert.equal(metrics.likes, 12)
    assert.equal(metrics.comments, 3)
    assert.equal(metrics.shares, 3)
    assert.equal(metrics.views, 90)
  })
})

describe('mastodon', () => {
  it('reads the counters of a status', () => {
    const metrics = parseMastodonStatus({
      favourites_count: 5,
      replies_count: 2,
      reblogs_count: 1,
    })
    assert.equal(metrics.likes, 5)
    assert.equal(metrics.comments, 2)
    assert.equal(metrics.shares, 1)
  })
})

describe('dev.to', () => {
  it('reads the counters of an article', () => {
    const metrics = parseDevArticle({ positive_reactions_count: 8, comments_count: 2 })
    assert.equal(metrics.likes, 8)
    assert.equal(metrics.comments, 2)
  })
})

describe('hashnode', () => {
  it('reads the counters of a post', () => {
    const metrics = parseHashnodePost({ data: { post: { reactionCount: 6, commentCount: 1 } } })
    assert.equal(metrics.likes, 6)
    assert.equal(metrics.comments, 1)
  })
})

describe('lemmy', () => {
  it('reads the counters of a post', () => {
    const metrics = parseLemmyPost({ post: { ups: 14, comments_count: 3 } })
    assert.equal(metrics.likes, 14)
    assert.equal(metrics.comments, 3)
  })
})

describe('facebook', () => {
  it('reads the counters of a post', () => {
    const metrics = parseFacebookPost({
      comments_count: 4,
      shares: { count: 2 },
      reactions: { summary: { total_count: 19 } },
    })
    assert.equal(metrics.likes, 19)
    assert.equal(metrics.comments, 4)
    assert.equal(metrics.shares, 2)
  })
})

describe('the insights of meta and threads', () => {
  it('reads the metrics that were asked for', () => {
    const metrics = parseInsights(
      {
        data: [
          { name: 'likes', values: [{ value: 12 }] },
          { name: 'replies', values: [{ value: 3 }] },
          { name: 'views', values: [{ value: 2341 }] },
        ],
      },
      { likes: 'likes', comments: 'replies', views: 'views' },
    )
    assert.equal(metrics.likes, 12)
    assert.equal(metrics.comments, 3)
    assert.equal(metrics.views, 2341)
  })

  it('leaves out the metrics the platform did not answer', () => {
    const metrics = parseInsights({ data: [{ name: 'likes', values: [{ value: 12 }] }] }, {
      likes: 'likes',
      comments: 'replies',
      views: 'views',
    })
    assert.equal(metrics.likes, 12)
    assert.equal(metrics.comments, undefined)
    assert.equal(metrics.views, undefined)
  })
})

describe('putting the numbers together', () => {
  it('keeps what is already known', () => {
    const merged = mergeMetrics({ likes: 4 }, { comments: 2 })
    assert.equal(merged.likes, 4)
    assert.equal(merged.comments, 2)
  })

  it('knows when there is nothing to show', () => {
    assert.equal(hasMetrics({}), false)
    assert.equal(hasMetrics({ views: 0 }), true)
  })
})

describe('the platforms that report something', () => {
  it('covers every platform that publishes posts', () => {
    const expected = [
      'x',
      'instagram',
      'facebook',
      'linkedin',
      'threads',
      'tiktok',
      'youtube',
      'pinterest',
      'reddit',
      'bluesky',
      'mastodon',
      'devto',
      'hashnode',
      'lemmy',
      'telegram',
      'discord',
      'wordpress',
      'dribbble',
    ]
    for (const platform of expected) {
      assert.ok(ENGAGEMENT_FETCHERS[platform], `${platform} has no reader`)
    }
  })

  it('says plainly that telegram and discord cannot report anything', async () => {
    const telegram = await ENGAGEMENT_FETCHERS.telegram(
      {
        provider: 'telegram',
        providerAccountId: '1',
        accountHandle: null,
        accessToken: 'token',
        pageId: null,
        config: {},
      },
      { externalId: '12', externalUrl: null },
    )
    assert.equal(telegram.supported, false)
    assert.ok(telegram.reason && telegram.reason.includes('Telegram'), telegram.reason)

    const discord = await ENGAGEMENT_FETCHERS.discord(
      {
        provider: 'discord',
        providerAccountId: '1',
        accountHandle: null,
        accessToken: 'token',
        pageId: null,
        config: {},
      },
      { externalId: '12', externalUrl: null },
    )
    assert.equal(discord.supported, false)
    assert.ok(discord.reason && discord.reason.includes('Discord'), discord.reason)
  })

  it('says that a post without an id cannot be read', async () => {
    const outcome = await ENGAGEMENT_FETCHERS.x(
      {
        provider: 'x',
        providerAccountId: '1',
        accountHandle: null,
        accessToken: 'token',
        pageId: null,
        config: {},
      },
      { externalId: null, externalUrl: null },
    )
    assert.equal(outcome.supported, false)
    assert.ok(outcome.reason && outcome.reason.includes('X'), outcome.reason)
  })
})
