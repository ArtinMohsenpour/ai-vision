import type { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres'

import { processSection } from '../../scripts/seed/content'
import type { Home } from '../payload-types'
import { isEmptyWebsite } from './data/empty-website'

type Locale = 'de' | 'en'
type Args = Pick<MigrateUpArgs, 'payload' | 'req'>
type Section = NonNullable<Home['sections']>[number]
type Item = NonNullable<Section['column1']>['content'] extends (infer I)[] | null | undefined ? I : never

/** The starter "How we work" section from the seed: what `up` replaces and `down` puts back. */
const starter = {
  de: {
    title: 'So arbeiten wir',
    subtitle: 'Vom ersten Gespräch bis nach dem Start – in vier klaren Schritten.',
    steps: [
      { title: 'Gespräch', text: 'Sie beschreiben Ihr Vorhaben, wir klären Ziele und Umfang.', icon: 'chatbot', logos: ['googlemeet', 'whatsapp'] },
      { title: 'Paket oder Angebot', text: 'Sie bestellen ein Paket oder erhalten ein Angebot zum Festpreis.', icon: 'payment', logos: ['stripe'] },
      { title: 'Umsetzung', text: 'Wir setzen um und zeigen Ihnen regelmäßig Zwischenstände.', icon: 'code', logos: ['nextdotjs', 'payloadcms', 'n8n'] },
      { title: 'Start und Betreuung', text: 'Gemeinsamer Test, dann live. Auf Wunsch übernehmen wir die Wartung.', icon: 'launch', logos: ['hetzner'] },
    ],
  },
  en: {
    title: 'How we work',
    subtitle: 'From the first conversation to after launch, in four clear steps.',
    steps: [
      { title: 'Conversation', text: 'You describe your project; we clarify goals and scope.', icon: 'chatbot', logos: ['googlemeet', 'whatsapp'] },
      { title: 'Package or quote', text: 'You order a package or receive a fixed-price quote.', icon: 'payment', logos: ['stripe'] },
      { title: 'Delivery', text: 'We build it and show you regular previews.', icon: 'code', logos: ['nextdotjs', 'payloadcms', 'n8n'] },
      { title: 'Launch and care', text: 'We test together, then go live. If you like, we handle maintenance.', icon: 'launch', logos: ['hetzner'] },
    ],
  },
}

/**
 * Rewrites the section that `matches` in a published home page; its first content item (the steps)
 * is replaced and later items (the "process in detail" button) stay. Pending drafts and edited
 * sections stay as they are. Each write keeps a restorable Payload version.
 */
async function rewrite(
  { payload, req }: Args,
  locale: Locale,
  matches: (section: Section, items: Item[]) => boolean,
  replace: (section: Section, items: Item[]) => Section,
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
    data: {
      sections: sections.map((section, at) => (at === index ? replace(section, section.column1?.content ?? []) : section)),
      _status: 'published',
    } as never,
  })
}

/** Turns the starter timeline into the numbered flow: large numbers, one short line each, no logos. */
export async function up(args: MigrateUpArgs): Promise<void> {
  if (await isEmptyWebsite(args.db)) return // a new database: `pnpm content:seed` writes the content
  for (const locale of ['de', 'en'] as const) {
    const { eyebrow, title, column1 } = processSection(locale)
    const [flow] = column1.content
    await rewrite(
      args,
      locale,
      (section, items) =>
        section.title === starter[locale].title &&
        items[0]?.type === 'steps' &&
        (items[0].stepsLayout ?? 'timeline') === 'timeline' &&
        items[0].steps?.length === 4 &&
        items[0].steps[0].title === starter[locale].steps[0].title,
      (section, items) => ({ ...section, eyebrow, title, subtitle: null, column1: { ...section.column1, content: [flow as Item, ...items.slice(1)] } }),
    )
  }
}

/** Puts the starter timeline back while the numbered flow is unchanged apart from its copy. */
export async function down(args: MigrateDownArgs): Promise<void> {
  for (const locale of ['de', 'en'] as const) {
    const { title } = processSection(locale)
    const { steps, ...heading } = starter[locale]
    await rewrite(
      args,
      locale,
      (section, items) => section.title === title && items[0]?.type === 'steps' && items[0].stepsLayout === 'flow',
      (section, items) => ({
        ...section,
        ...heading,
        column1: {
          ...section.column1,
          content: [{ type: 'steps', stepsLayout: 'timeline', steps } as Item, ...items.slice(1)],
        },
      }),
    )
  }
}
