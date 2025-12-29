const REDDIT_HOSTS = new Set(['reddit.com', 'www.reddit.com', 'old.reddit.com', 'new.reddit.com'])
const SHORT_REDDIT_HOST = 'redd.it'

export interface RedditComment {
  author: string
  body: string
  score: number
  depth: number
}

export interface RedditPostData {
  title: string
  selftext: string
  author: string
  subreddit: string
  url: string
  isVideo: boolean
  isSelf: boolean
  isGallery: boolean
  mediaUrl: string | null
  permalink: string
  numComments: number
  score: number
  domain: string
  comments: RedditComment[]
}

export function isRedditUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.toLowerCase()
    return REDDIT_HOSTS.has(host) || host === SHORT_REDDIT_HOST
  } catch {
    return false
  }
}

export function isRedditPostUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.toLowerCase()

    if (host === SHORT_REDDIT_HOST) {
      return parsed.pathname.length > 1
    }

    if (!REDDIT_HOSTS.has(host)) return false

    return /\/r\/[^/]+\/comments\/[^/]+/.test(parsed.pathname)
  } catch {
    return false
  }
}

export function extractRedditPostId(url: string): string | null {
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.toLowerCase()

    if (host === SHORT_REDDIT_HOST) {
      const id = parsed.pathname.split('/')[1]
      return id && id.length > 0 ? id : null
    }

    if (!REDDIT_HOSTS.has(host)) return null

    const match = parsed.pathname.match(/\/r\/[^/]+\/comments\/([^/]+)/)
    return match ? match[1] : null
  } catch {
    return null
  }
}

export function toRedditJsonUrl(url: string): string | null {
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.toLowerCase()

    if (host === SHORT_REDDIT_HOST) {
      const id = parsed.pathname.split('/')[1]
      if (!id) return null
      return `https://www.reddit.com/comments/${id}.json`
    }

    if (!REDDIT_HOSTS.has(host)) return null

    const cleanPath = parsed.pathname.replace(/\/$/, '')
    return `https://www.reddit.com${cleanPath}.json`
  } catch {
    return null
  }
}

export async function fetchRedditPost(
  url: string,
  fetchFn: typeof fetch,
  options: { timeoutMs?: number } = {}
): Promise<RedditPostData | null> {
  const jsonUrl = toRedditJsonUrl(url)
  if (!jsonUrl) return null

  const controller = new AbortController()
  const timeoutMs = options.timeoutMs ?? 30000
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await fetchFn(jsonUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'summarize-cli/1.0',
        Accept: 'application/json',
      },
    })

    if (!response.ok) {
      return null
    }

    const json = await response.json()
    return parseRedditJsonResponse(json)
  } catch {
    return null
  } finally {
    clearTimeout(timeoutId)
  }
}

const MAX_COMMENTS = 15
const MAX_COMMENT_DEPTH = 3

function parseRedditJsonResponse(json: unknown): RedditPostData | null {
  if (!Array.isArray(json) || json.length === 0) {
    return null
  }

  const listing = json[0]
  if (!listing || typeof listing !== 'object' || !('data' in listing)) {
    return null
  }

  const listingData = listing.data as { children?: unknown[] }
  if (!Array.isArray(listingData.children) || listingData.children.length === 0) {
    return null
  }

  const postWrapper = listingData.children[0] as { data?: Record<string, unknown> }
  const post = postWrapper?.data
  if (!post) {
    return null
  }

  const isVideo = Boolean(post.is_video)
  const isSelf = Boolean(post.is_self)
  const isGallery = Boolean(post.is_gallery)

  let mediaUrl: string | null = null
  if (isVideo && post.media && typeof post.media === 'object') {
    const media = post.media as { reddit_video?: { fallback_url?: string } }
    mediaUrl = media.reddit_video?.fallback_url ?? null
  }

  const comments = parseCommentsListing(json[1])

  return {
    title: String(post.title ?? ''),
    selftext: String(post.selftext ?? ''),
    author: String(post.author ?? '[deleted]'),
    subreddit: String(post.subreddit ?? ''),
    url: String(post.url ?? ''),
    isVideo,
    isSelf,
    isGallery,
    mediaUrl,
    permalink: String(post.permalink ?? ''),
    numComments: Number(post.num_comments ?? 0),
    score: Number(post.score ?? 0),
    domain: String(post.domain ?? ''),
    comments,
  }
}

function parseCommentsListing(listing: unknown): RedditComment[] {
  if (!listing || typeof listing !== 'object' || !('data' in listing)) {
    return []
  }

  const listingData = listing as { data?: { children?: unknown[] } }
  if (!Array.isArray(listingData.data?.children)) {
    return []
  }

  const comments: RedditComment[] = []
  collectComments(listingData.data.children, comments, 0)
  return comments.slice(0, MAX_COMMENTS)
}

function collectComments(
  children: unknown[],
  result: RedditComment[],
  depth: number
): void {
  if (depth > MAX_COMMENT_DEPTH || result.length >= MAX_COMMENTS) {
    return
  }

  for (const child of children) {
    if (result.length >= MAX_COMMENTS) break

    if (!child || typeof child !== 'object') continue
    const wrapper = child as { kind?: string; data?: Record<string, unknown> }

    if (wrapper.kind !== 't1') continue

    const data = wrapper.data
    if (!data) continue

    const author = String(data.author ?? '[deleted]')
    const body = String(data.body ?? '').trim()
    const score = Number(data.score ?? 0)

    if (body && author !== 'AutoModerator' && !body.startsWith('[removed]') && !body.startsWith('[deleted]')) {
      result.push({ author, body, score, depth })
    }

    if (data.replies && typeof data.replies === 'object') {
      const replies = data.replies as { data?: { children?: unknown[] } }
      if (Array.isArray(replies.data?.children)) {
        collectComments(replies.data.children, result, depth + 1)
      }
    }
  }
}

export function formatRedditPostContent(post: RedditPostData): string {
  const lines: string[] = []

  lines.push(`# ${post.title}`)
  lines.push('')
  lines.push(`Posted by u/${post.author} in r/${post.subreddit}`)
  lines.push('')

  if (post.isSelf && post.selftext) {
    lines.push(post.selftext)
  } else if (!post.isSelf) {
    if (post.isVideo) {
      lines.push(`[Video post - external link: ${post.url}]`)
    } else if (post.isGallery) {
      lines.push(`[Gallery post - external link: ${post.url}]`)
    } else {
      lines.push(`Link: ${post.url}`)
    }
  }

  if (post.comments.length > 0) {
    lines.push('')
    lines.push('---')
    lines.push('')
    lines.push('## Top Comments')
    lines.push('')

    for (const comment of post.comments) {
      const indent = '  '.repeat(comment.depth)
      const scoreLabel = comment.score !== 0 ? ` (${comment.score} points)` : ''
      lines.push(`${indent}**u/${comment.author}**${scoreLabel}:`)

      const bodyLines = comment.body.split('\n')
      for (const bodyLine of bodyLines) {
        lines.push(`${indent}${bodyLine}`)
      }
      lines.push('')
    }
  }

  return lines.join('\n').trim()
}
