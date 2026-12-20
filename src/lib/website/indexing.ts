import type { MetadataRoute } from 'next'

/** Search engines may index the site only when SITE_INDEXING is exactly `on` (production only). */
export function isIndexingOn(env: Record<string, string | undefined> = process.env): boolean {
  return env.SITE_INDEXING === 'on'
}

/**
 * Every image is served from /api/media/file/ (src/lib/media-url.ts). Crawlers use the longest
 * matching rule, so that allow beats `Disallow: /api` and the rest of the API stays hidden. The
 * admin's live preview routes (/preview, /en/preview) answer 404 to crawlers and stay blocked.
 */
export function robotsFor(indexing: boolean, origin: string): MetadataRoute.Robots {
  if (!indexing) return { rules: [{ userAgent: '*', disallow: '/' }] }
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/api/media/file/'],
        disallow: ['/admin', '/api', '/preview', '/en/preview'],
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
  }
}
