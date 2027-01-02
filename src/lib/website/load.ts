import config from '@payload-config'
import { unstable_cache } from 'next/cache'
import { getPayload } from 'payload'
import { cache } from 'react'

import type { Author, Footer, Guide, Home, Media, Navbar, Product, Service } from '@/payload-types'
import type { WebsiteLocale, WebsitePageSlug } from '@/lib/pages'
import { vatRateOf } from '@/lib/shop/config'
import type { VatRate } from '@/lib/shop/types'
import { guideLanguages, hasLanguage, indexable } from './guides'
import { WEBSITE_CACHE_BUILD, WEBSITE_CACHE_SECONDS, WEBSITE_CACHE_TAG } from './cache'

/** Every fixed page global has the same fields (see src/globals/pages.ts). */
export type WebsitePage = Omit<Home, 'id'> & { id: number }
export type ContentSection = NonNullable<WebsitePage['sections']>[number]

/**
 * Public reads only: no user and `overrideAccess: false`, so visitors get published content.
 *
 * Every read is cached under one tag. Pages render once and are then served from the cache
 * without touching the database; Payload's afterChange hooks expire the tag on publish
 * (src/hooks/revalidate.ts). `cache()` also dedupes calls within one render.
 */
const publicRead = () => getPayload({ config })

function cached<Args extends unknown[], Result>(
  key: string,
  fn: (...args: Args) => Promise<Result>,
) {
  return cache(
    unstable_cache(fn, ['website', WEBSITE_CACHE_BUILD, key], {
      tags: [WEBSITE_CACHE_TAG],
      revalidate: WEBSITE_CACHE_SECONDS,
    }),
  )
}

const published = <T extends { _status?: string | null }>(doc: T): T | null =>
  doc._status === 'published' ? doc : null

export const loadPage = cached(
  'loadPage',
  async (slug: WebsitePageSlug, locale: WebsiteLocale): Promise<WebsitePage | null> => {
    const payload = await publicRead()
    const page = await payload.findGlobal({
      slug,
      locale,
      fallbackLocale: 'de',
      overrideAccess: false,
      depth: 1,
    })
    return published(page as WebsitePage)
  },
)

export const loadNavbar = cached(
  'loadNavbar',
  async (locale: WebsiteLocale): Promise<Navbar | null> => {
    const payload = await publicRead()
    const navbar = await payload.findGlobal({
      slug: 'navbar',
      locale,
      fallbackLocale: 'de',
      overrideAccess: false,
      depth: 1,
    })
    return published(navbar)
  },
)

export const loadFooter = cached(
  'loadFooter',
  async (locale: WebsiteLocale): Promise<{ footer: Footer | null; logo: Media | null }> => {
    const payload = await publicRead()
    const [footer, navbar] = await Promise.all([
      payload.findGlobal({
        slug: 'footer',
        locale,
        fallbackLocale: 'de',
        overrideAccess: false,
        depth: 1,
      }),
      loadNavbar(locale),
    ])
    const own = published(footer)
    const logo =
      (typeof own?.logo === 'object' && own.logo) ||
      (typeof navbar?.logo === 'object' && navbar.logo) ||
      null
    return { footer: own, logo }
  },
)

/** Published services in their sort order (for service cards and the services overview). */
export const loadServices = cached(
  'loadServices',
  async (locale: WebsiteLocale): Promise<Service[]> => {
    const payload = await publicRead()
    const { docs } = await payload.find({
      collection: 'services',
      locale,
      fallbackLocale: 'de',
      overrideAccess: false,
      depth: 1,
      limit: 50,
      sort: 'sortOrder',
      where: { _status: { equals: 'published' } },
    })
    return docs
  },
)

export const loadService = cached(
  'loadService',
  async (slug: string, locale: WebsiteLocale): Promise<Service | null> => {
    const payload = await publicRead()
    const { docs } = await payload.find({
      collection: 'services',
      locale,
      fallbackLocale: 'de',
      overrideAccess: false,
      depth: 1,
      limit: 1,
      where: { and: [{ slug: { equals: slug } }, { _status: { equals: 'published' } }] },
    })
    return docs[0] ?? null
  },
)

/** Published products in their sort order, also those in preparation. */
export const loadProducts = cached(
  'loadProducts',
  async (locale: WebsiteLocale): Promise<Product[]> => {
    const payload = await publicRead()
    const { docs } = await payload.find({
      collection: 'products',
      locale,
      fallbackLocale: 'de',
      overrideAccess: false,
      depth: 1,
      limit: 50,
      sort: 'sortOrder',
      where: { _status: { equals: 'published' } },
    })
    return docs
  },
)

/** A product that has its own page, or null. */
export async function loadProduct(slug: string, locale: WebsiteLocale): Promise<Product | null> {
  const products = await loadProducts(locale)
  return products.find((product) => product.slug === slug && product.state === 'available') ?? null
}

/**
 * A guide as lists show it (index, service page, sitemap, llms.txt): no body, FAQ or sources, and
 * the service as its id, so a cached list stays far below the data cache's 2 MB entry limit.
 */
export type GuideCard = Pick<
  Guide,
  'id' | 'slug' | 'title' | 'summary' | 'publishedAt' | 'reviewedAt' | 'updatedAt' | 'cover'
> & { service: number | null; seo?: { noIndex?: boolean | null } | null }

/**
 * Published guides that exist in the language (title, summary and body; see `hasLanguage`), newest
 * first. The body is read only for that check and is not returned.
 */
export const loadGuides = cached(
  'loadGuides',
  async (locale: WebsiteLocale): Promise<GuideCard[]> => {
    const payload = await publicRead()
    const { docs } = await payload.find({
      collection: 'guides',
      locale,
      fallbackLocale: locale === 'en' ? false : 'de',
      overrideAccess: false,
      depth: 1,
      limit: 200,
      sort: '-publishedAt',
      where: { _status: { equals: 'published' } },
      select: {
        slug: true,
        title: true,
        summary: true,
        body: true,
        publishedAt: true,
        reviewedAt: true,
        updatedAt: true,
        cover: true,
        service: true,
        seo: { noIndex: true },
      },
      populate: { services: { slug: true } },
    })
    return docs.filter(hasLanguage).map(({ body: _body, service, ...card }) => ({
      ...card,
      service: typeof service === 'object' ? (service?.id ?? null) : (service ?? null),
    }))
  },
)

/** The newest published guides of one service, in the language (see `loadGuides`). */
export const loadGuidesForService = cached(
  'loadGuidesForService',
  async (serviceId: number, locale: WebsiteLocale, limit?: number): Promise<GuideCard[]> => {
    const guides = await loadGuides(locale)
    return guides.filter((guide) => guide.service === serviceId).slice(0, limit ?? 3)
  },
)

/**
 * Published guides with their full text, for the chat assistant. Not cached here: the chat caches
 * the passages it builds from them (src/lib/chat/knowledge.ts), and whole bodies could outgrow a
 * data cache entry. Guides hidden from search engines (`seo.noIndex`) are left out.
 */
export async function loadGuideTexts(locale: WebsiteLocale) {
  const payload = await publicRead()
  const { docs } = await payload.find({
    collection: 'guides',
    locale,
    fallbackLocale: locale === 'en' ? false : 'de',
    overrideAccess: false,
    depth: 0,
    limit: 200,
    sort: '-publishedAt',
    where: { _status: { equals: 'published' } },
    select: { slug: true, title: true, summary: true, body: true, faq: true, seo: { noIndex: true } },
  })
  return docs.filter((guide) => hasLanguage(guide) && indexable(guide))
}

export const loadGuide = cached(
  'loadGuide',
  async (slug: string, locale: WebsiteLocale): Promise<Guide | null> => {
    const payload = await publicRead()
    const { docs } = await payload.find({
      collection: 'guides',
      locale,
      fallbackLocale: locale === 'en' ? false : 'de',
      overrideAccess: false,
      depth: 1,
      limit: 1,
      where: { and: [{ slug: { equals: slug } }, { _status: { equals: 'published' } }] },
    })
    const guide = docs[0] ?? null
    // A guide written only in the other language has no page here.
    return guide && hasLanguage(guide) ? guide : null
  },
)

/**
 * A guide's author for display. English guides load without the German fallback, which also
 * empties the author's untranslated role and bio; this read keeps the fallback.
 */
export const loadAuthor = cached(
  'loadAuthor',
  async (id: number, locale: WebsiteLocale): Promise<Author | null> => {
    const payload = await publicRead()
    const { docs } = await payload.find({
      collection: 'authors',
      locale,
      fallbackLocale: 'de',
      overrideAccess: false,
      depth: 1,
      limit: 1,
      where: { id: { equals: id } },
    })
    return docs[0] ?? null
  },
)

/** Languages in which a published guide exists (for metadata, the sitemap and hreflang). */
export const loadGuideLanguages = cached(
  'loadGuideLanguages',
  async (slug: string): Promise<WebsiteLocale[]> => {
    const payload = await publicRead()
    const { docs } = await payload.find({
      collection: 'guides',
      locale: 'all',
      overrideAccess: false,
      depth: 0,
      limit: 1,
      where: { and: [{ slug: { equals: slug } }, { _status: { equals: 'published' } }] },
    })
    return docs[0] ? guideLanguages(docs[0]) : []
  },
)

/** True when any section of the page contains a content item of this type. */
export function usesContentType(sections: WebsitePage['sections'], type: string) {
  return Boolean(
    sections?.some((section) =>
      [
        section.column1,
        'column2' in section ? section.column2 : null,
        'column3' in section ? section.column3 : null,
      ].some((column) => column?.content?.some((item) => item.type === type)),
    ),
  )
}

/** True when any section of the page contains a service-cards item. */
export const usesServiceCards = (sections: WebsitePage['sections']) =>
  usesContentType(sections, 'services')

/** Public shop settings for prices on the website (the notification email is never readable here). */
export const loadShopSettings = cached(
  'loadShopSettings',
  async (
    locale: WebsiteLocale,
  ): Promise<{ vatRate: VatRate; priceNote: string; orderingEnabled: boolean }> => {
    const payload = await publicRead()
    const settings = await payload.findGlobal({
      slug: 'shop-settings',
      locale,
      fallbackLocale: 'de',
      overrideAccess: false,
      depth: 0,
    })
    return {
      vatRate: vatRateOf(settings.vatRate),
      priceNote: settings.priceNote ?? '',
      orderingEnabled: settings.orderingEnabled === true,
    }
  },
)
