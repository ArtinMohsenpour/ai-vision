import type { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres'

import { audienceSection } from '../../scripts/seed/content'
import type { Home } from '../payload-types'
import { isEmptyWebsite } from './data/empty-website'

type Locale = 'de' | 'en'
type Args = Pick<MigrateUpArgs, 'payload' | 'req'>
type Section = NonNullable<Home['sections']>[number]
type Item = NonNullable<Section['column1']>['content'] extends (infer I)[] | null | undefined ? I : never

/** The starter "Who we help" section from the seed: what `up` replaces and `down` puts back. */
const starter = {
  de: {
    title: 'Was wir für Unternehmen wie Ihres bauen',
    subtitle: 'Typische Aufgaben aus dem Alltag – und wie wir sie lösen.',
    useCases: [
      ['Restaurants', 'Das Telefon klingelt im Service, Reservierungen gehen verloren.', 'Ein KI-Assistent beantwortet Fragen und nimmt Reservierungen an – rund um die Uhr.', 'restaurant', 'ki-telefon-und-chat-assistenten'],
      ['Läden', 'Kundinnen und Kunden finden Sie online nicht.', 'Eine schnelle Website mit Öffnungszeiten und lokaler Suchmaschinenoptimierung.', 'shop', 'websites'],
      ['Selbstständige', 'Angebote, Rechnungen und E-Mails kosten jeden Abend Zeit.', 'Automatisierungen erledigen wiederkehrende Aufgaben im Hintergrund.', 'briefcase', 'ki-automatisierung'],
      ['Handwerk', 'Aufträge und Termine stehen auf Zetteln und in Chats.', 'Eine einfache App, in der alle Aufträge an einem Ort sind.', 'tools', 'software-und-apps'],
    ],
  },
  en: {
    title: 'What we build for businesses like yours',
    subtitle: 'Everyday problems, and how we solve them.',
    useCases: [
      ['Restaurants', 'The phone rings during service and bookings get lost.', 'An AI assistant answers questions and takes bookings, day and night.', 'restaurant', 'ki-telefon-und-chat-assistenten'],
      ['Shops', "Customers can't find you online.", 'A fast website with opening hours and local search optimisation.', 'shop', 'websites'],
      ['Freelancers', 'Quotes, invoices and emails eat your evenings.', 'Automations handle the repetitive work in the background.', 'briefcase', 'ki-automatisierung'],
      ['Trades', 'Jobs and appointments live on paper and in chats.', 'A simple app that keeps every job in one place.', 'tools', 'software-und-apps'],
    ],
  },
}

async function serviceIds({ payload, req }: Args) {
  const { docs } = await payload.find({ collection: 'services', limit: 100, depth: 0, select: { slug: true }, req })
  const ids = new Map(docs.map(({ slug, id }) => [slug, id]))
  return (slug: string) => ids.get(slug)
}

/**
 * Rewrites the section that `matches` in a published home page. Pending drafts and edited sections
 * stay as they are. Each write keeps a restorable Payload version.
 */
async function rewrite(
  { payload, req }: Args,
  locale: Locale,
  matches: (section: Section, items: Item[]) => boolean,
  replace: (section: Section) => Section,
) {
  const home = await payload.findGlobal({ slug: 'home', locale, fallbackLocale: false, depth: 0, draft: true, req })
  if (home._status !== 'published') return
  const sections = home.sections ?? []
  const index = sections.findIndex(
    (section) => section.blockType === 'fullWidth' && matches(section, section.column1?.content ?? []),
  )
  if (index === -1) return
  await payload.updateGlobal({
    slug: 'home',
    locale,
    req,
    data: { sections: sections.map((section, at) => (at === index ? replace(section) : section)), _status: 'published' } as never,
  })
}

/** Replaces the four starter cards with the highlighted list, adding mid-sized companies. */
export async function up(args: MigrateUpArgs): Promise<void> {
  if (await isEmptyWebsite(args.db)) return // a new database: `pnpm content:seed` writes the content
  const serviceId = await serviceIds(args)
  for (const locale of ['de', 'en'] as const) {
    const { eyebrow, title, subtitle, column1 } = audienceSection(locale, serviceId)
    await rewrite(
      args,
      locale,
      (section, items) =>
        section.title === starter[locale].title &&
        items.length === 1 &&
        items[0].type === 'useCases' &&
        (items[0].useCasesLayout ?? 'cards') === 'cards' &&
        items[0].useCases?.length === 4 &&
        items[0].useCases[0].title === starter[locale].useCases[0][0],
      (section) => ({ ...section, eyebrow, title, subtitle, column1: column1 as Section['column1'] }),
    )
  }
}

/** Puts the starter cards back while the highlighted list is unchanged apart from its copy. */
export async function down(args: MigrateDownArgs): Promise<void> {
  const serviceId = await serviceIds(args)
  for (const locale of ['de', 'en'] as const) {
    const { title } = audienceSection(locale, serviceId)
    const { useCases, ...heading } = starter[locale]
    await rewrite(
      args,
      locale,
      (section, items) => section.title === title && items[0]?.type === 'useCases' && items[0].useCasesLayout === 'list',
      (section) => ({
        ...section,
        ...heading,
        column1: {
          content: [
            {
              type: 'useCases',
              useCasesLayout: 'cards',
              useCases: useCases.map(([name, problem, solution, icon, slug]) => ({
                title: name,
                problem,
                solution,
                icon,
                service: serviceId(slug) ?? null,
              })),
            } as Item,
          ],
        },
      }),
    )
  }
}
