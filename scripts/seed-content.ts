/**
 * Publishes bilingual starter content: the six service pages, every page global, the navbar and
 * the footer. Each area is seeded only while it is empty (no versions / no service pages), so it
 * is safe to run again and never overwrites edits.
 *
 *   pnpm content:seed
 */
import config from '@payload-config'
import { getPayload, type GlobalSlug, type Payload } from 'payload'

import { websitePages } from '../src/lib/pages'
import { ensureServiceHighlightMedia } from '../src/migrations/data/service-highlight-media'
import { portfolioSamples } from '../src/migrations/data/portfolio-samples'
import { portfolioFilmSamples } from '../src/migrations/data/portfolio-film-samples'
import { footerData, navbarData, pageData, serviceData, serviceSeeds } from './seed/content'
import { onlineShopHighlights } from '../src/lib/website/online-shop-highlights'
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
    const originals = await portfolioSamples(payload)
    const films = await portfolioFilmSamples(payload)
    const samples = [
      ...originals.map((project) => ({
        ...project,
        video: project.title === 'Forma' ? films.formaVideo : null,
      })),
      ...films.projects,
    ]
    const projects = (locale: 'de' | 'en') =>
      samples.map((sample) => ({
        title: sample.title,
        image: sample.image,
        video: sample.video,
        ...sample[locale],
      }))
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
    const highlights = await ensureServiceHighlightMedia(payload)
    const shopMedia = await ensureServiceHighlightMedia(payload, undefined, onlineShopHighlights)
    highlights.push(...shopMedia)
    const created: { id: number; slug: string }[] = []
    for (const seed of serviceSeeds) {
      const serviceHighlights = highlights.filter(({ slug }) => slug === seed.slug)
      const data = (locale: 'de' | 'en', selfId?: number) => ({
        ...serviceData(seed, locale, selfId, created),
        heroFeatures: serviceHighlights.map((feature) => ({
          label: feature[locale],
          image: feature.mediaId,
        })),
        _status: 'published',
      })
      const service = await payload.create({
        collection: 'services',
        locale: 'de',
        data: data('de') as never,
      })
      // Again with its own id, which the "Package and price" section points to.
      const german = await payload.update({
        collection: 'services',
        id: service.id,
        locale: 'de',
        data: data('de', service.id) as never,
      })
      await payload.update({
        collection: 'services',
        id: service.id,
        locale: 'en',
        data: withRowIds(german, data('en', service.id)) as never,
      })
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

const de = pageData('de', services.de)
const en = pageData('en', services.en)
for (const { slug } of websitePages) {
  await publishGlobal(payload, slug, de[slug], en[slug])
}
await publishGlobal(payload, 'navbar', navbarData('de', services.de), navbarData('en', services.en))
await publishGlobal(payload, 'footer', footerData('de', services.de), footerData('en', services.en))

payload.logger.info('Starter content done.')
process.exit(0)
