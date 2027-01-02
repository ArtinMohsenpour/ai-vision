import type { Metadata } from 'next'

import { localizedPath } from '@/i18n/routing'
import { mediaPath } from '@/lib/media-url'
import type { WebsiteLocale } from '@/lib/pages'
import type { Media } from '@/payload-types'

export const SITE_NAME = 'Rheino'

export function siteOrigin() {
  return new URL(process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000').origin
}

/** The Cologne skyline, shown in link previews of pages without their own sharing image. */
export const defaultShareImage = (alt: string) => ({
  url: '/hero/rhine-services-share.jpg',
  alt,
  width: 1200,
  height: 630,
})

const OG_LOCALES = { de: 'de_DE', en: 'en_GB' } as const

type Seo =
  | {
      title?: string | null
      description?: string | null
      image?: number | Media | null
      noIndex?: boolean | null
    }
  | null
  | undefined

/** Title, description, canonical and language URLs, Open Graph and Twitter data for a page. */
export function seoMetadata({
  path,
  seo,
  fallbackTitle,
  fallbackDescription,
  fallbackImage,
  locale,
  languages = ['de', 'en'],
}: {
  path: string
  seo: Seo
  fallbackTitle: string
  fallbackDescription?: string | null
  fallbackImage?: { url: string; alt: string; width: number; height: number }
  locale: WebsiteLocale
  /** Languages the page exists in (a guide may be German only). Alternates list only these. */
  languages?: readonly WebsiteLocale[]
}): Metadata {
  const base = siteOrigin()
  const href = (language: string) => `${base}${localizedPath(language, path)}`
  const title = seo?.title?.trim() || fallbackTitle
  const description = seo?.description?.trim() || fallbackDescription?.trim() || undefined
  const media = typeof seo?.image === 'object' ? seo.image : null
  // Sharing previews use the 1600 px WebP when it exists (Payload generates it on upload).
  const imageURL = mediaPath(media?.sizes?.wide?.url) ?? mediaPath(media?.url)
  const image = media && imageURL ? { url: imageURL, alt: media.alt } : fallbackImage
  return {
    metadataBase: new URL(base),
    title,
    description,
    alternates: {
      canonical: href(locale),
      languages: Object.fromEntries([
        ...languages.map((language) => [language, href(language)]),
        // x-default is the German page, so only a page that exists in German has one.
        ...(languages.includes('de') ? [['x-default', href('de')]] : []),
      ]),
    },
    robots: seo?.noIndex ? { index: false, follow: false } : { index: true, follow: true },
    openGraph: {
      type: 'website',
      siteName: SITE_NAME,
      title,
      description,
      url: href(locale),
      locale: OG_LOCALES[locale],
      alternateLocale: languages
        .filter((language) => language !== locale)
        .map((language) => OG_LOCALES[language]),
      images: image ? [image] : [],
    },
    twitter: {
      card: image ? 'summary_large_image' : 'summary',
      title,
      description,
      images: image ? [image.url] : [],
    },
  }
}
