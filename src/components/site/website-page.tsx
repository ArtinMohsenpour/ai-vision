import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'

import { ClientMessages } from '@/i18n/client-messages'
import { websitePage, type WebsiteLocale, type WebsitePageSlug } from '@/lib/pages'
import { loadPage, loadServices, usesServiceCards, type WebsitePage } from '@/lib/website/load'
import { SITE_NAME, seoMetadata } from '@/lib/website/metadata'
import { faqJsonLd, faqPageJsonLd } from '@/lib/website/structured-data'
import { FaqTopics } from './faq-topics'
import { Hero } from './hero'
import { JsonLd } from './json-ld'
import { PageBand } from './page-band'
import { PageHeading } from './page-heading'
import { ProjectShowcase } from './project-showcase'
import { Sections } from './sections'

export type PageProps = { params: Promise<{ locale: string }> }

// Marketing pages get the faint landscape band; legal pages stay plain. Home has its own hero.
const BAND_PAGES: ReadonlySet<WebsitePageSlug> = new Set([
  'services-overview',
  'pricing',
  'about',
  'how-it-works',
  'faq',
  'guides-overview',
  'contact',
])

export async function websitePageMetadata(
  slug: WebsitePageSlug,
  { params }: PageProps,
  /** Title and description while the page is unpublished (pages that render a fallback). */
  fallback?: { title: string; description?: string },
): Promise<Metadata> {
  const locale = (await params).locale as WebsiteLocale
  const page = await loadPage(slug, locale)
  const definition = websitePage(slug)!
  if (!page && slug !== 'home' && !fallback) return {}
  const t = await getTranslations({ locale, namespace: 'Meta' })
  return seoMetadata({
    path: definition.path,
    seo: page?.seo,
    fallbackTitle:
      slug === 'home'
        ? t('title')
        : `${page?.title?.trim() || fallback?.title || definition[locale]} | ${SITE_NAME}`,
    fallbackDescription:
      page?.subtitle ||
      (page ? undefined : fallback?.description) ||
      (slug === 'home' ? t('description') : undefined),
    // Pages without their own sharing image show the Cologne skyline in link previews.
    fallbackImage: { url: '/hero/rhine-services-share.jpg', alt: t('sharingAlt'), width: 1200, height: 630 },
    locale,
  })
}

/** Renders a fixed page from its Payload global. Unpublished pages return 404 (except Home). */
export async function WebsitePageView({
  slug,
  params,
  fallback,
  afterHeading,
  headingShortcut,
}: PageProps & {
  slug: WebsitePageSlug
  fallback?: Partial<WebsitePage>
  /** Rendered between the page heading and the sections, e.g. the pricing grid. */
  afterHeading?: ReactNode
  headingShortcut?: { href: string; label: string }
}) {
  const locale = (await params).locale as WebsiteLocale
  // Lets next-intl render this page statically (no request headers needed).
  setRequestLocale(locale)
  const publishedPage = await loadPage(slug, locale)
  const page = publishedPage ?? (fallback ? (fallback as WebsitePage) : null)
  if (!page) notFound()
  return (
    <WebsitePageContent
      slug={slug}
      locale={locale}
      page={page}
      isFallback={!publishedPage}
      afterHeading={afterHeading}
      headingShortcut={headingShortcut}
    />
  )
}

/**
 * The body of a fixed page, shared by the public route (published content, cached) and the live
 * preview route (the admin's draft, src/app/(frontend)/[locale]/preview), so the two cannot drift.
 */
export async function WebsitePageContent({
  slug,
  locale,
  page,
  isFallback = false,
  afterHeading,
  headingShortcut,
}: {
  slug: WebsitePageSlug
  locale: WebsiteLocale
  page: WebsitePage
  /** True while Home shows its placeholder text (nothing published yet). */
  isFallback?: boolean
  afterHeading?: ReactNode
  headingShortcut?: { href: string; label: string }
}) {
  const isHome = slug === 'home'
  const services =
    (isHome && !isFallback) || usesServiceCards(page.sections) ? await loadServices(locale) : []
  const sections = <Sections sections={page.sections} locale={locale} services={services} />
  const isFaq = slug === 'faq'
  return (
    <>
      {isHome ? (
        <>
          <Hero
            eyebrow={page.eyebrow}
            title={page.title}
            subtitle={page.subtitle}
            actions={page.actions}
            heroArtwork={page.heroArtwork}
            services={services}
          />
          <div className="mx-auto max-w-6xl px-4 sm:px-6">{sections}</div>
          {page.projects?.length ? (
            <ClientMessages namespaces={['Portfolio']}>
              <ProjectShowcase projects={page.projects} locale={locale} />
            </ClientMessages>
          ) : null}
        </>
      ) : (
        <>
          {BAND_PAGES.has(slug) && <PageBand />}
          <PageHeading
            eyebrow={page.eyebrow}
            title={page.title}
            subtitle={page.subtitle}
            actions={page.actions}
            shortcut={headingShortcut}
          />
          {isFaq && <FaqTopics sections={page.sections} locale={locale} />}
          {afterHeading}
          {sections}
        </>
      )}
      <JsonLd data={isFaq ? faqPageJsonLd(locale, page) : faqJsonLd(page.sections)} />
    </>
  )
}
