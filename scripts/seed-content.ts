/**
 * Publishes bilingual starter content: service and product pages, every page global, the navbar and
 * the footer. Each area is seeded only while it is empty (no versions / no service pages), so it
 * is safe to run again and never overwrites edits.
 *
 *   pnpm content:seed
 */
import config from '@payload-config'
import { getPayload, type GlobalSlug, type Payload } from 'payload'

import { websitePages } from '../src/lib/pages'
import { ensureServiceHighlightMedia, serviceHighlights as starterHighlights } from '../src/migrations/data/service-highlight-media'
import { homePortfolio } from '../src/migrations/data/home-portfolio'
import { portfolioRows } from '../src/migrations/data/portfolio-projects'
import { footerData, navbarData, pageData, serviceData, serviceSeeds } from './seed/content'
import { eInvoiceHighlights } from './seed/e-invoice'
import { aiStartHighlights } from '../src/lib/website/ai-start-highlights'
import { chatAssistantHighlights } from '../src/lib/website/chat-assistant-highlights'
import { onlineShopHighlights } from '../src/lib/website/online-shop-highlights'
import { publishProducts } from './seed/publish-products'
import { publishSeedService } from './seed/publish-service'
import { withRowIds } from './seed/row-ids'

type Row = Record<string, unknown>

async function isEmptyGlobal(payload: Payload, slug: GlobalSlug) {
  const versions = await payload.findGlobalVersions({ slug, limit: 1, depth: 0 })
  return versions.totalDocs === 0
}

async function publishGlobal(payload: Payload, slug: GlobalSlug, de: Row, en: Row) {
  if (!(await isEmptyGlobal(payload, slug))) {
    payload.logger.info(`Skipped ${slug}: it already has content.`)
    return
  }
  if (slug === 'home') {
    // Real work only, in today's order (src/migrations/data/home-portfolio.ts).
    const projects = await portfolioRows(payload, undefined, homePortfolio)
    de = { ...de, projects: projects('de') }
    en = { ...en, projects: projects('en') }
  }
  await payload.updateGlobal({ slug, locale: 'de', data: { ...de, _status: 'published' } as never })
  const saved = await payload.findGlobal({ slug, locale: 'de', depth: 0 })
  await payload.updateGlobal({
    slug,
    locale: 'en',
    data: { ...(withRowIds(saved, en) as Row), _status: 'published' } as never,
  })
  payload.logger.info(`Published ${slug}.`)
}

async function seedServices(payload: Payload) {
  const existing = await payload.find({ collection: 'services', limit: 0, depth: 0 })
  if (existing.totalDocs === 0) {
    const highlights = await ensureServiceHighlightMedia(
      payload,
      undefined,
      starterHighlights.filter(({ slug }) => serviceSeeds.some((seed) => seed.slug === slug)),
    )
    const aiStartMedia = await ensureServiceHighlightMedia(payload, undefined, aiStartHighlights)
    const chatMedia = await ensureServiceHighlightMedia(payload, undefined, chatAssistantHighlights)
    const shopMedia = await ensureServiceHighlightMedia(payload, undefined, onlineShopHighlights)
    const invoiceMedia = await ensureServiceHighlightMedia(payload, undefined, eInvoiceHighlights)
    highlights.push(...aiStartMedia, ...chatMedia, ...shopMedia, ...invoiceMedia)
    const created: { id: number; slug: string }[] = []
    for (const seed of serviceSeeds) {
      const serviceHighlights = highlights.filter(({ slug }) => slug === seed.slug)
      const service = await publishSeedService(payload, (locale, selfId) => ({
        ...serviceData(seed, locale, selfId, created),
        heroFeatures: serviceHighlights.map((feature) => ({
          label: feature[locale],
          image: feature.mediaId,
        })),
      }))
      created.push({ id: service.id, slug: seed.slug })
    }
    payload.logger.info(`Published ${serviceSeeds.length} service pages.`)
  } else {
    payload.logger.info('Skipped service pages: some already exist.')
  }
  const load = async (locale: 'de' | 'en') =>
    (
      await payload.find({
        collection: 'services',
        locale,
        depth: 0,
        limit: 20,
        sort: 'sortOrder',
        where: { _status: { equals: 'published' } },
      })
    ).docs.map(({ id, title, summary, slug }) => ({ id, title, summary, slug }))
  return { de: await load('de'), en: await load('en') }
}

const payload = await getPayload({ config })
const services = await seedServices(payload)
await publishProducts(payload)

const de = pageData('de', services.de)
const en = pageData('en', services.en)
for (const { slug } of websitePages) {
  await publishGlobal(payload, slug, de[slug], en[slug])
}
await publishGlobal(payload, 'navbar', navbarData('de', services.de), navbarData('en', services.en))
await publishGlobal(payload, 'footer', footerData('de', services.de), footerData('en', services.en))

payload.logger.info('Starter content done.')
process.exit(0)
