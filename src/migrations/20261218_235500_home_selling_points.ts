import type { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres'

import { whyRheinoSection } from '../../scripts/seed/content'
import type { Home } from '../payload-types'
import { isEmptyWebsite } from './data/empty-website'

type Locale = 'de' | 'en'
type Args = Pick<MigrateUpArgs, 'payload' | 'req'>
type Section = NonNullable<Home['sections']>[number]

/** The starter "Why Rheino" section from the seed: what `up` replaces and `down` puts back. */
const starter = {
  de: {
    title: 'Warum mit uns arbeiten',
    subtitle: 'Ein kleines Studio mit festen Preisen, klarer Sprache und Servern in Deutschland.',
    cards: [
      { title: 'Feste Preise', text: 'Sie wissen vorher, was es kostet.', icon: 'payment', tag: 'Festpreis pro Paket' },
      { title: 'Für kleine Unternehmen', text: 'Lösungen in einer Größe, die zu Ihnen passt.', icon: 'shop', tag: 'Läden · Restaurants · Selbstständige' },
      { title: 'Daten in Deutschland', text: 'Hosting in Deutschland, datensparsam umgesetzt.', icon: 'shield', tag: 'Server bei Hetzner in Deutschland' },
    ],
  },
  en: {
    title: 'Why work with us',
    subtitle: 'A small studio with fixed prices, plain language and servers in Germany.',
    cards: [
      { title: 'Fixed prices', text: 'You know the cost before we start.', icon: 'payment', tag: 'Fixed price per package' },
      { title: 'Built for small businesses', text: 'Solutions sized to fit your business.', icon: 'shop', tag: 'Shops · restaurants · freelancers' },
      { title: 'Data in Germany', text: 'Hosted in Germany, built with privacy in mind.', icon: 'shield', tag: 'Hetzner servers in Germany' },
    ],
  },
}

// Titles may hold non-breaking spaces; compare them as plain text.
const plain = (value: unknown) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : value)

/**
 * Finds the section that `matches` in a published home page and rewrites it. Pending drafts and
 * edited sections stay as they are. Each write keeps a restorable Payload version.
 */
async function rewrite(
  { payload, req }: Args,
  locale: Locale,
  matches: (section: Section) => boolean,
  replace: (section: Section) => Section,
) {
  const home = await payload.findGlobal({ slug: 'home', locale, fallbackLocale: false, depth: 0, draft: true, req })
  if (home._status !== 'published') return
  const sections = home.sections ?? []
  const index = sections.findIndex(matches)
  if (index === -1) return
  await payload.updateGlobal({
    slug: 'home',
    locale,
    req,
    data: { sections: sections.map((section, at) => (at === index ? replace(section) : section)), _status: 'published' } as never,
  })
}

/** Rewrites the starter "Why Rheino" section as four highlight cards (speed, prices, security, small businesses). */
export async function up(args: MigrateUpArgs): Promise<void> {
  if (await isEmptyWebsite(args.db)) return // a new database: `pnpm content:seed` writes the content
  for (const locale of ['de', 'en'] as const) {
    const { eyebrow, title, subtitle, column1 } = whyRheinoSection(locale)
    await rewrite(
      args,
      locale,
      (section) => {
        const items = section.column1?.content
        return (
          section.blockType === 'fullWidth' &&
          section.title === starter[locale].title &&
          items?.length === 1 &&
          items[0].type === 'cards' &&
          items[0].cards?.length === 3 &&
          items[0].cards[0].title === starter[locale].cards[0].title
        )
      },
      (section) => ({ ...section, eyebrow, title, subtitle, column1 }) as Section,
    )
  }
}

/** Puts the starter section back while the highlight section is unchanged apart from its copy. */
export async function down(args: MigrateDownArgs): Promise<void> {
  for (const locale of ['de', 'en'] as const) {
    const { title } = whyRheinoSection(locale)
    const { cards, ...heading } = starter[locale]
    await rewrite(
      args,
      locale,
      (section) => {
        const items = section.column1?.content
        return (
          section.blockType === 'fullWidth' &&
          plain(section.title) === plain(title) &&
          items?.length === 1 &&
          items[0].type === 'cards' &&
          items[0].cardStyle === 'highlight'
        )
      },
      (section) =>
        ({
          ...section,
          ...heading,
          column1: { content: [{ type: 'cards', numbered: false, cardStyle: 'standard', cards }] },
        }) as Section,
    )
  }
}
