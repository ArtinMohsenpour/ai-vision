import { describe, expect, it } from 'vitest'

import { isIndexingOn, robotsFor } from '@/lib/website/indexing'

describe('isIndexingOn', () => {
  it('is true only when SITE_INDEXING equals "on"', () => {
    expect(isIndexingOn({ SITE_INDEXING: 'on' })).toBe(true)
    for (const value of ['ON', '1', 'true', '', undefined]) {
      expect(isIndexingOn({ SITE_INDEXING: value })).toBe(false)
    }
    expect(isIndexingOn({})).toBe(false)
  })
})

describe('robotsFor', () => {
  it('blocks everything and lists no sitemap while indexing is off', () => {
    expect(robotsFor(false, 'https://rheino.de')).toEqual({
      rules: [{ userAgent: '*', disallow: '/' }],
    })
  })

  it('allows the site and its images, hides admin, api and previews, and lists the sitemap while indexing is on', () => {
    // Images are served from /api/media/file/. The longer, more specific allow wins over
    // `Disallow: /api` (longest match), so logos, sharing images and covers stay crawlable.
    expect(robotsFor(true, 'https://rheino.de')).toEqual({
      rules: [
        {
          userAgent: '*',
          allow: ['/', '/api/media/file/'],
          disallow: ['/admin', '/api', '/preview', '/en/preview'],
        },
      ],
      sitemap: 'https://rheino.de/sitemap.xml',
    })
  })
})
