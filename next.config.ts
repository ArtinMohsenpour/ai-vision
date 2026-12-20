import { withPayload } from '@payloadcms/next/withPayload'
import type { NextConfig } from 'next'
import createNextIntlPlugin from 'next-intl/plugin'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(__filename)

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts')

const nextConfig: NextConfig = {
  output: 'standalone',
  // The invoice PDF renderer runs in Node as is; its fonts ship with the standalone build.
  serverExternalPackages: ['@react-pdf/renderer'],
  outputFileTracingIncludes: { '/**/*': ['./src/lib/invoices/pdf/fonts/**/*'] },
  env: {
    // New for every build: cached CMS data from an older build (maybe before a migration) is never reused.
    WEBSITE_CACHE_BUILD: Date.now().toString(36),
  },
  async headers() {
    // Files in public/ are served with max-age=0, so every visit asked again for the hero image,
    // the videos and the icons. Like Payload media (src/lib/media.ts), they keep their names when
    // replaced, so browsers may reuse them for a day and refresh them in the background after that.
    const cacheForADay = [
      { key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' },
    ]
    return ['/hero/:file*', '/service-highlights/:file*', '/service-icons/:file*', '/icon.svg'].map(
      (source) => ({ source, headers: cacheForADay }),
    )
  },
  images: {
    localPatterns: [
      {
        pathname: '/api/media/file/**',
      },
    ],
  },
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      '.cjs': ['.cts', '.cjs'],
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    }

    return webpackConfig
  },
  turbopack: {
    root: path.resolve(dirname),
  },
}

const payloadConfig = withPayload(withNextIntl(nextConfig), { devBundleServerPackages: false })

/**
 * withPayload sends `Accept-CH` and `Critical-CH: Sec-CH-Prefers-Color-Scheme` (the admin's
 * light/dark theme) on every route. `Critical-CH` makes Chrome throw away a visitor's first page
 * response and request it again with the hint: a full extra round trip on the public website.
 * Only the admin reads the hint, so those headers are limited to /admin.
 */
const CLIENT_HINT_HEADERS = new Set(['Accept-CH', 'Critical-CH', 'Vary'])
const payloadHeaders = payloadConfig.headers

export default {
  ...payloadConfig,
  async headers() {
    const rules = (await payloadHeaders?.()) ?? []
    return rules.flatMap((rule) => {
      if (rule.source !== '/:path*' || !rule.headers.some(({ key }) => key === 'Critical-CH'))
        return [rule]
      const hints = rule.headers.filter(({ key }) => CLIENT_HINT_HEADERS.has(key))
      const others = rule.headers.filter(({ key }) => !CLIENT_HINT_HEADERS.has(key))
      return [
        { ...rule, source: '/admin/:path*', headers: hints },
        ...(others.length ? [{ ...rule, headers: others }] : []),
      ]
    })
  },
} satisfies NextConfig
