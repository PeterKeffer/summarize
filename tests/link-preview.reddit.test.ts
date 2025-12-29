import { describe, expect, it, vi } from 'vitest'
import {
  extractRedditPostId,
  fetchRedditPost,
  formatRedditPostContent,
  isRedditPostUrl,
  isRedditUrl,
  toRedditJsonUrl,
} from '../packages/core/src/content/link-preview/content/reddit-utils.js'

describe('reddit URL detection', () => {
  it('detects reddit.com URLs', () => {
    expect(isRedditUrl('https://reddit.com/r/test')).toBe(true)
    expect(isRedditUrl('https://www.reddit.com/r/test')).toBe(true)
    expect(isRedditUrl('https://old.reddit.com/r/test')).toBe(true)
    expect(isRedditUrl('https://new.reddit.com/r/test')).toBe(true)
  })

  it('detects redd.it short URLs', () => {
    expect(isRedditUrl('https://redd.it/abc123')).toBe(true)
  })

  it('rejects non-reddit URLs', () => {
    expect(isRedditUrl('https://example.com')).toBe(false)
    expect(isRedditUrl('https://twitter.com')).toBe(false)
  })
})

describe('reddit post URL detection', () => {
  it('detects post URLs', () => {
    expect(isRedditPostUrl('https://reddit.com/r/test/comments/abc123/my_title')).toBe(true)
    expect(isRedditPostUrl('https://www.reddit.com/r/test/comments/xyz789')).toBe(true)
    expect(isRedditPostUrl('https://old.reddit.com/r/learnprogramming/comments/abc123/test')).toBe(
      true
    )
  })

  it('detects redd.it short URLs as post URLs', () => {
    expect(isRedditPostUrl('https://redd.it/abc123')).toBe(true)
  })

  it('rejects non-post reddit URLs', () => {
    expect(isRedditPostUrl('https://reddit.com/r/test')).toBe(false)
    expect(isRedditPostUrl('https://reddit.com')).toBe(false)
  })
})

describe('extractRedditPostId', () => {
  it('extracts post ID from full URLs', () => {
    expect(extractRedditPostId('https://reddit.com/r/test/comments/abc123/my_title')).toBe(
      'abc123'
    )
    expect(extractRedditPostId('https://www.reddit.com/r/test/comments/xyz789')).toBe('xyz789')
  })

  it('extracts post ID from redd.it URLs', () => {
    expect(extractRedditPostId('https://redd.it/abc123')).toBe('abc123')
  })

  it('returns null for non-post URLs', () => {
    expect(extractRedditPostId('https://reddit.com/r/test')).toBe(null)
    expect(extractRedditPostId('https://example.com')).toBe(null)
  })
})

describe('toRedditJsonUrl', () => {
  it('converts post URLs to JSON API URLs', () => {
    expect(toRedditJsonUrl('https://reddit.com/r/test/comments/abc123/my_title')).toBe(
      'https://www.reddit.com/r/test/comments/abc123/my_title.json'
    )
    expect(toRedditJsonUrl('https://reddit.com/r/test/comments/abc123/my_title/')).toBe(
      'https://www.reddit.com/r/test/comments/abc123/my_title.json'
    )
  })

  it('converts redd.it URLs to JSON API URLs', () => {
    expect(toRedditJsonUrl('https://redd.it/abc123')).toBe(
      'https://www.reddit.com/comments/abc123.json'
    )
  })

  it('returns null for non-reddit URLs', () => {
    expect(toRedditJsonUrl('https://example.com')).toBe(null)
  })
})

describe('formatRedditPostContent', () => {
  it('formats text posts', () => {
    const content = formatRedditPostContent({
      title: 'Test Post',
      selftext: 'This is the post content',
      author: 'testuser',
      subreddit: 'test',
      url: 'https://reddit.com/r/test/comments/abc123',
      isVideo: false,
      isSelf: true,
      isGallery: false,
      mediaUrl: null,
      permalink: '/r/test/comments/abc123',
      numComments: 10,
      score: 100,
      domain: 'self.test',
      comments: [],
    })

    expect(content).toContain('# Test Post')
    expect(content).toContain('Posted by u/testuser in r/test')
    expect(content).toContain('This is the post content')
  })

  it('formats link posts', () => {
    const content = formatRedditPostContent({
      title: 'Cool Link',
      selftext: '',
      author: 'linkuser',
      subreddit: 'links',
      url: 'https://example.com/article',
      isVideo: false,
      isSelf: false,
      isGallery: false,
      mediaUrl: null,
      permalink: '/r/links/comments/def456',
      numComments: 5,
      score: 50,
      domain: 'example.com',
      comments: [],
    })

    expect(content).toContain('# Cool Link')
    expect(content).toContain('Link: https://example.com/article')
  })

  it('formats video posts', () => {
    const content = formatRedditPostContent({
      title: 'Video Post',
      selftext: '',
      author: 'videouser',
      subreddit: 'videos',
      url: 'https://v.redd.it/abc123',
      isVideo: true,
      isSelf: false,
      isGallery: false,
      mediaUrl: 'https://v.redd.it/abc123/DASH_720.mp4',
      permalink: '/r/videos/comments/ghi789',
      numComments: 20,
      score: 200,
      domain: 'v.redd.it',
      comments: [],
    })

    expect(content).toContain('# Video Post')
    expect(content).toContain('[Video post - external link:')
  })

  it('formats posts with comments', () => {
    const content = formatRedditPostContent({
      title: 'Discussion Post',
      selftext: 'What do you think?',
      author: 'op',
      subreddit: 'askreddit',
      url: 'https://reddit.com/r/askreddit/comments/xyz',
      isVideo: false,
      isSelf: true,
      isGallery: false,
      mediaUrl: null,
      permalink: '/r/askreddit/comments/xyz',
      numComments: 50,
      score: 100,
      domain: 'self.askreddit',
      comments: [
        { author: 'commenter1', body: 'Great question!', score: 42, depth: 0 },
        { author: 'replier', body: 'I agree with this', score: 10, depth: 1 },
        { author: 'commenter2', body: 'Another perspective here', score: 25, depth: 0 },
      ],
    })

    expect(content).toContain('## Top Comments')
    expect(content).toContain('**u/commenter1** (42 points)')
    expect(content).toContain('Great question!')
    expect(content).toContain('**u/replier** (10 points)')
    expect(content).toContain('I agree with this')
    expect(content).toContain('**u/commenter2** (25 points)')
  })
})

describe('fetchRedditPost', () => {
  it('fetches and parses Reddit JSON API response with comments', async () => {
    const mockResponse = [
      {
        data: {
          children: [
            {
              data: {
                title: 'Test Post',
                selftext: 'Content here',
                author: 'testuser',
                subreddit: 'test',
                url: 'https://reddit.com/r/test/comments/abc123',
                is_video: false,
                is_self: true,
                is_gallery: false,
                permalink: '/r/test/comments/abc123',
                num_comments: 5,
                score: 42,
                domain: 'self.test',
              },
            },
          ],
        },
      },
      {
        data: {
          children: [
            {
              kind: 't1',
              data: {
                author: 'commenter1',
                body: 'Great post!',
                score: 10,
                replies: '',
              },
            },
            {
              kind: 't1',
              data: {
                author: 'commenter2',
                body: 'Thanks for sharing',
                score: 5,
                replies: {
                  data: {
                    children: [
                      {
                        kind: 't1',
                        data: {
                          author: 'replier',
                          body: 'I agree',
                          score: 2,
                          replies: '',
                        },
                      },
                    ],
                  },
                },
              },
            },
          ],
        },
      },
    ]

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockResponse),
    })

    const result = await fetchRedditPost(
      'https://reddit.com/r/test/comments/abc123/test',
      mockFetch as unknown as typeof fetch
    )

    expect(mockFetch).toHaveBeenCalledWith(
      'https://www.reddit.com/r/test/comments/abc123/test.json',
      expect.objectContaining({
        headers: expect.objectContaining({
          'User-Agent': 'summarize-cli/1.0',
        }),
      })
    )

    expect(result).toEqual({
      title: 'Test Post',
      selftext: 'Content here',
      author: 'testuser',
      subreddit: 'test',
      url: 'https://reddit.com/r/test/comments/abc123',
      isVideo: false,
      isSelf: true,
      isGallery: false,
      mediaUrl: null,
      permalink: '/r/test/comments/abc123',
      numComments: 5,
      score: 42,
      domain: 'self.test',
      comments: [
        { author: 'commenter1', body: 'Great post!', score: 10, depth: 0 },
        { author: 'commenter2', body: 'Thanks for sharing', score: 5, depth: 0 },
        { author: 'replier', body: 'I agree', score: 2, depth: 1 },
      ],
    })
  })

  it('returns null on failed fetch', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
    })

    const result = await fetchRedditPost(
      'https://reddit.com/r/test/comments/abc123/test',
      mockFetch as unknown as typeof fetch
    )

    expect(result).toBe(null)
  })

  it('returns null for invalid JSON response', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ invalid: 'structure' }),
    })

    const result = await fetchRedditPost(
      'https://reddit.com/r/test/comments/abc123/test',
      mockFetch as unknown as typeof fetch
    )

    expect(result).toBe(null)
  })

  it('returns null for non-reddit URLs', async () => {
    const mockFetch = vi.fn()

    const result = await fetchRedditPost(
      'https://example.com',
      mockFetch as unknown as typeof fetch
    )

    expect(result).toBe(null)
    expect(mockFetch).not.toHaveBeenCalled()
  })
})
