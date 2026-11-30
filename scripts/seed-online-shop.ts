/**
 * Replaces the "Web3 on request" service with the online shop on an existing install.
 * Run with pnpm payload run scripts/seed-online-shop.ts (fresh installs get it from the seed).
 *
 * - The Web3 service becomes the online shop in German and English: slug, page, highlights,
 *   package, extras and SEO texts. It keeps its id, so links to it keep working.
 * - Navbar and footer links to it get the new label and move next to Websites.
 * - The Websites FAQ that said online shops are "on request" links to the new page instead.
 *
 * Navbar, footer and Websites are skipped when they have a pending draft or were edited.
 * Set ONLINE_SHOP_OVERWRITE=1 to apply the starter content again to an existing online shop
 * page (while the copy is still being shaped). That replaces its content and prices.
 * Use ONLINE_SHOP_HIGHLIGHTS_ONLY=1 to publish just the two localized highlight lists.
 */
import { isDeepStrictEqual } from 'node:util'
import config from '@payload-config'
import {
  commitTransaction,
  createLocalReq,
  getPayload,
  initTransaction,
  killTransaction,
  type PayloadRequest,
} from 'payload'

import { ensureServiceHighlightMedia } from '../src/migrations/data/service-highlight-media'
import type { Footer, Navbar, Service } from '../src/payload-types'
import { richText } from './seed/lexical'
import { ONLINE_SHOP_SLUG, onlineShopSeed, onlineShopService } from './seed/online-shop'
import { onlineShopHighlights } from '../src/lib/website/online-shop-highlights'
import { withRowIds } from './seed/row-ids'

const locales = ['de', 'en'] as const
type Locale = (typeof locales)[number]
const overwrite = process.env.ONLINE_SHOP_OVERWRITE === '1'

const payload = await getPayload({ config })
const req = await createLocalReq({}, payload)

type LinkRow = { label?: string | null; link?: { service?: unknown } | null; id?: string | null }

const linksTo = (row: LinkRow, serviceId: number) => {
  const target = row.link?.service
  return (typeof target === 'object' && target ? (target as { id: unknown }).id : target) === serviceId
}

/** Rename the link to the shop and move it right after the link to Websites. */
function relink<T extends LinkRow>(rows: T[], shopId: number, websitesId: number | undefined, label: string) {
  const index = rows.findIndex((row) => linksTo(row, shopId))
  if (index === -1) return rows
  const next = [...rows]
  const [shop] = next.splice(index, 1)
  const after = websitesId === undefined ? -1 : next.findIndex((row) => linksTo(row, websitesId))
  next.splice(after === -1 ? index : after + 1, 0, { ...shop, label })
  return next
}

/** Published German and English content, or null when a draft is pending. */
async function publishedGlobal<T>(slug: 'navbar' | 'footer', request: PayloadRequest) {
  const result = {} as Record<Locale, T>
  for (const locale of locales) {
    const options = { slug, locale, depth: 0, fallbackLocale: false, req: request } as const
    const published = await payload.findGlobal(options)
    const latest = await payload.findGlobal({ ...options, draft: true })
    if (published._status !== 'published' || !isDeepStrictEqual(published, latest)) return null
    result[locale] = published as T
  }
  return result
}

async function updateNavigation(shopId: number, websitesId: number | undefined) {
  const navbar = await publishedGlobal<Navbar>('navbar', req)
  if (navbar) {
    for (const locale of locales) {
      const items = navbar[locale].items?.map((item) =>
        item.children
          ? { ...item, children: relink(item.children, shopId, websitesId, onlineShopSeed[locale].title) }
          : item,
      )
      await payload.updateGlobal({ slug: 'navbar', locale, depth: 0, data: { items, _status: 'published' }, req })
    }
    payload.logger.info('Updated the navbar link.')
  } else payload.logger.info('Skipped the navbar: it has a pending draft.')

  const footer = await publishedGlobal<Footer>('footer', req)
  if (footer) {
    for (const locale of locales) {
      const columns = footer[locale].columns?.map((column) => ({
        ...column,
        links: column.links ? relink(column.links, shopId, websitesId, onlineShopSeed[locale].title) : column.links,
      }))
      await payload.updateGlobal({ slug: 'footer', locale, depth: 0, data: { columns, _status: 'published' }, req })
    }
    payload.logger.info('Updated the footer link.')
  } else payload.logger.info('Skipped the footer: it has a pending draft.')
}

// The Websites FAQ "I need something special" offered online shops on request.
const websitesFaq: Record<Locale, { before: string; after: string }> = {
  de: {
    before:
      'Mehr Seiten, ein Online-Shop, eine Buchungsfunktion oder eine zweite Sprache? Schreiben Sie uns, was Sie vorhaben – wir erstellen Ihnen ein individuelles Angebot.',
    after:
      'Mehr Seiten, eine Buchungsfunktion oder eine zweite Sprache? Schreiben Sie uns, was Sie vorhaben – wir erstellen Ihnen ein individuelles Angebot. Für Onlineshops gibt es ein eigenes Paket: [Onlineshops](/services/online-shop).',
  },
  en: {
    before:
      'More pages, an online shop, a booking feature or a second language? Tell us what you have in mind and we will prepare a custom quote.',
    after:
      'More pages, a booking feature or a second language? Tell us what you have in mind and we will prepare a custom quote. Online shops have their own package: [Online shops](/services/online-shop).',
  },
}

const plainText = (value: unknown): string =>
  !value || typeof value !== 'object'
    ? ''
    : 'text' in value && typeof value.text === 'string' && !('root' in value)
      ? value.text
      : Object.values(value).map(plainText).join('')

async function linkFromWebsites() {
  const { docs } = await payload.find({
    collection: 'services',
    where: { slug: { equals: 'websites' } },
    depth: 0,
    limit: 1,
    req,
  })
  const websites = docs[0]
  if (!websites) return
  const updates: Partial<Record<Locale, Service['sections']>> = {}
  for (const locale of locales) {
    const options = { collection: 'services', id: websites.id, locale, depth: 0, fallbackLocale: false, req } as const
    const published = await payload.findByID(options)
    const latest = await payload.findByID({ ...options, draft: true })
    if (published._status !== 'published' || !isDeepStrictEqual(published, latest)) {
      payload.logger.info('Skipped the Websites FAQ: it has a pending draft.')
      return
    }
    let found = false
    const sections = published.sections?.map((section) => ({
      ...section,
      column1: {
        ...section.column1,
        content: section.column1?.content?.map((item) => ({
          ...item,
          faq: item.faq?.map((entry) => {
            if (plainText(entry.answer).trim() !== websitesFaq[locale].before) return entry
            found = true
            return { ...entry, answer: richText(websitesFaq[locale].after) as typeof entry.answer }
          }),
        })),
      },
    })) as Service['sections']
    if (!found) {
      payload.logger.info('Skipped the Websites FAQ: its text was edited.')
      return
    }
    updates[locale] = sections
  }
  for (const locale of locales) {
    await payload.update({
      collection: 'services',
      id: websites.id,
      locale,
      depth: 0,
      data: { sections: updates[locale], _status: 'published' },
      req,
    })
  }
  payload.logger.info('Linked the online shop from the Websites FAQ.')
}

await initTransaction(req)
try {
  const { docs } = await payload.find({
    collection: 'services',
    depth: 0,
    draft: true,
    pagination: false,
    where: { slug: { in: ['web3', ONLINE_SHOP_SLUG, 'websites', 'seo-und-ki-suche'] } },
    req,
  })
  const bySlug = new Map(docs.map((doc) => [doc.slug, doc]))
  const web3 = bySlug.get('web3')
  const existingShop = bySlug.get(ONLINE_SHOP_SLUG)
  const highlightsOnly = process.env.ONLINE_SHOP_HIGHLIGHTS_ONLY === '1'
  let target = highlightsOnly ? existingShop : undefined
  if (!highlightsOnly && !existingShop) target = web3
  if (!highlightsOnly && !web3 && overwrite) target = existingShop

  if (!target) {
    await killTransaction(req)
    payload.logger.info(
      web3 && existingShop
        ? 'Skipped: both a Web3 and an online shop service exist. Delete one in the admin first.'
        : existingShop
          ? 'Skipped: the online shop already exists. Set ONLINE_SHOP_OVERWRITE=1 to apply the starter content again.'
          : 'Skipped: there is no Web3 service to replace.',
    )
  } else {
    if (highlightsOnly && target._status !== 'published') {
      throw new Error('The shop has an unpublished draft. Publish or resolve it before updating highlights.')
    }
    const media = await ensureServiceHighlightMedia(payload, req, onlineShopHighlights)
    const heroFeatures = (locale: Locale) =>
      media.map((feature, index) => ({
        id: target.heroFeatures?.[index]?.id ?? undefined,
        label: feature[locale],
        image: feature.mediaId,
      }))
    const seoServiceId = bySlug.get('seo-und-ki-suche')?.id
    const data = (locale: Locale) => ({
      ...(highlightsOnly ? {} : onlineShopService(locale, target.id, seoServiceId)),
      heroFeatures: heroFeatures(locale),
    })

    const german = await payload.update({
      collection: 'services',
      id: target.id,
      locale: 'de',
      depth: 0,
      data: { ...data('de'), _status: 'published' } as never,
      req,
    })
    await payload.update({
      collection: 'services',
      id: target.id,
      locale: 'en',
      depth: 0,
      data: { ...(withRowIds(german, data('en')) as object), _status: 'published' } as never,
      req,
    })
    payload.logger.info(`Published the online shop page (service ${target.id}).`)

    if (web3 && !highlightsOnly) {
      await updateNavigation(target.id, bySlug.get('websites')?.id)
      await linkFromWebsites()
    }
    await commitTransaction(req)
  }
} catch (error) {
  await killTransaction(req)
  throw error
}
process.exit(0)
