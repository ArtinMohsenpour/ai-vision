import type { Metadata } from 'next'
import { setRequestLocale } from 'next-intl/server'
import { notFound, redirect } from 'next/navigation'

import { GuideArticle } from '@/components/site/guide-article'
import { JsonLd } from '@/components/site/json-ld'
import { isPublicMedia } from '@/components/site/media-image'
import { PageBand } from '@/components/site/page-band'
import { isSlug } from '@/fields/slug'
import { localizedPath } from '@/i18n/routing'
import { mediaPath } from '@/lib/media-url'
import type { WebsiteLocale } from '@/lib/pages'
import { guidePath } from '@/lib/website/guides'
import { loadAuthor, loadGuide, loadGuideLanguages, loadService } from '@/lib/website/load'
import { SITE_NAME, seoMetadata } from '@/lib/website/metadata'
import { guideJsonLd } from '@/lib/website/structured-data'
import type { Guide } from '@/payload-types'

type Props = { params: Promise<{ locale: string; slug: string }> }

// Rendered on first visit, then cached until content is published (see the locale layout).
export function generateStaticParams() {
  return []
}

async function guideFor(params: Props['params']) {
  const { locale, slug } = await params
  const language = locale as WebsiteLocale
  return { locale: language, slug, guide: isSlug(slug) ? await loadGuide(slug, language) : null }
}

/** The cover's 1600 px WebP as the sharing image, when the guide has no SEO image. */
function coverImage(guide: Guide) {
  const cover = isPublicMedia(guide.cover) ? guide.cover : null
  if (!cover) return undefined
  const file = cover.sizes?.wide && mediaPath(cover.sizes.wide.url) ? cover.sizes.wide : cover
  const url = mediaPath(file.url)
  return url && file.width && file.height
    ? { url, alt: cover.alt ?? '', width: file.width, height: file.height }
    : undefined
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, guide } = await guideFor(params)
  if (!guide) return {}
  return seoMetadata({
    path: guidePath(guide.slug),
    seo: guide.seo,
    fallbackTitle: `${guide.title} | ${SITE_NAME}`,
    fallbackDescription: guide.summary,
    fallbackImage: coverImage(guide),
    languages: await loadGuideLanguages(guide.slug),
    locale,
  })
}

export default async function GuidePage({ params }: Props) {
  const { locale, slug, guide } = await guideFor(params)
  setRequestLocale(locale)
  if (!guide) {
    // A German guide without an English version: its English URL leads to the English index.
    // Temporary (307), as the translation may be published later.
    if (locale === 'en' && isSlug(slug) && (await loadGuideLanguages(slug)).includes('de')) {
      redirect(localizedPath('en', '/guides'))
    }
    notFound()
  }
  const authorId = typeof guide.author === 'object' ? guide.author?.id : guide.author
  const serviceSlug = typeof guide.service === 'object' ? guide.service?.slug : null
  // English guides load without the German fallback, which also empties the untranslated fields
  // of the service and author they include; both are read again here with the fallback. The
  // service is only included when it is public, so a hidden one stays null.
  const [author, service] = await Promise.all([
    authorId ? loadAuthor(authorId, locale) : null,
    serviceSlug ? loadService(serviceSlug, locale) : null,
  ])
  return (
    <>
      <PageBand />
      <GuideArticle guide={guide} author={author} service={service} locale={locale} />
      <JsonLd data={guideJsonLd(locale, guide, author, service)} />
    </>
  )
}
