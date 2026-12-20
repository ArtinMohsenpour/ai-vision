import type { MigrateUpArgs } from '@payloadcms/db-postgres'

import {
  assurancesSection,
  handoverSection,
  servicesOverviewIntro,
  startingPointsSection,
} from '../../scripts/seed/services-overview'
import type { ServicesOverview } from '../payload-types'
import { isEmptyWebsite } from './data/empty-website'

type Locale = 'de' | 'en'
type Section = NonNullable<ServicesOverview['sections']>[number]
type Item = NonNullable<Section['column1']>['content'] extends (infer I)[] | null | undefined ? I : never

/** Starter titles and texts from the seed, recognised before anything is replaced. */
const starter = {
  de: {
    subtitle: 'Rheino ist ein Studio aus Köln',
    prices: { title: 'Leistungen und Einstiegspreise', subtitle: 'Vergleichen Sie die Grundpakete.' },
    useCases: 'Was möchten Sie in Ihrem Betrieb verbessern?',
    assurances: 'Was Sie vor dem Start wissen',
    handover: 'Vom ersten Briefing bis zur Übergabe',
  },
  en: {
    subtitle: 'Rheino is a Cologne studio',
    prices: { title: 'Services and starting prices', subtitle: 'Compare the base packages.' },
    useCases: 'What would you like to improve in your business?',
    assurances: 'What you’ll know before we start',
    handover: 'From brief to handover',
  },
}

const first = (section: Section): Item | undefined => section.column1?.content?.[0]

/**
 * Services overview without the card overload: the use cases become the highlighted list, the
 * assurances open columns and the steps the numbered flow, with shorter copy and shorter intros.
 * The service cards with prices stay. Only untouched starter sections of a published page change,
 * so editorial work and pending drafts stay as they are. Each write keeps a restorable Payload
 * version; restore an earlier one from the version history to undo.
 */
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  if (await isEmptyWebsite(db)) return // a new database: `pnpm content:seed` writes the content
  const { docs } = await payload.find({ collection: 'services', limit: 100, depth: 0, select: { slug: true }, req })
  const ids = new Map(docs.map(({ slug, id }) => [slug, id]))
  const serviceId = (slug: string) => ids.get(slug)

  for (const locale of ['de', 'en'] as const satisfies Locale[]) {
    const page = await payload.findGlobal({ slug: 'services-overview', locale, fallbackLocale: false, depth: 0, draft: true, req })
    if (page._status !== 'published') continue
    const was = starter[locale]
    const replacement = (section: Section) => {
      const item = first(section)
      const swap = (next: ReturnType<typeof handoverSection>): Section =>
        ({ ...section, title: next.title, subtitle: null, tone: 'plain', column1: next.column1 }) as Section
      if (section.title === was.useCases && item?.type === 'useCases' && (item.useCasesLayout ?? 'cards') === 'cards') {
        return swap(startingPointsSection(locale, serviceId))
      }
      if (section.title === was.assurances && item?.type === 'cards' && (item.cardStyle ?? 'standard') === 'standard') {
        return swap(assurancesSection(locale))
      }
      if (section.title === was.handover && item?.type === 'steps' && (item.stepsLayout ?? 'timeline') === 'timeline') {
        return swap(handoverSection(locale))
      }
      if (section.title === was.prices.title && section.subtitle?.startsWith(was.prices.subtitle)) {
        return { ...section, subtitle: servicesOverviewIntro[locale].prices }
      }
      return section
    }
    const sections = (page.sections ?? []).map((section) => {
      const next = replacement(section)
      // The starting-points list keeps its own subtitle.
      return next !== section && section.title === was.useCases
        ? { ...next, subtitle: startingPointsSection(locale, serviceId).subtitle }
        : next
    })
    const subtitle = page.subtitle?.startsWith(was.subtitle) ? servicesOverviewIntro[locale].subtitle : page.subtitle
    const changed = subtitle !== page.subtitle || sections.some((section, index) => section !== page.sections?.[index])
    if (!changed) continue
    await payload.updateGlobal({
      slug: 'services-overview',
      locale,
      req,
      data: { subtitle, sections, _status: 'published' } as never,
    })
  }
}

export async function down(): Promise<void> {
  // Editorial revisions are restored in Payload's version history so later edits survive rollbacks.
}
