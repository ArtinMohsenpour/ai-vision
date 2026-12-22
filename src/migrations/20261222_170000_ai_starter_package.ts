import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

import { aiStartSeed, aiStartService } from '../../scripts/seed/ai-start'
import { publishSeedService } from '../../scripts/seed/publish-service'
import { withRowIds } from '../../scripts/seed/row-ids'
import { AI_START_SLUG, aiStartHighlights } from '../lib/website/ai-start-highlights'
import { CHAT_ASSISTANT_SLUG } from '../lib/website/chat-assistant-highlights'
import type { Footer, Navbar } from '../payload-types'
import { isEmptyWebsite } from './data/empty-website'
import { ensureServiceHighlightMedia } from './data/service-highlight-media'

type Locale = 'de' | 'en'
type Args = Pick<MigrateUpArgs, 'payload' | 'req'>
type LinkRow = { id?: string | null; label: string; link?: { service?: unknown } | null }

const MAX_MENU_LINKS = 12

/** Publishes the service, or the unpublished draft of it. A published page is left alone. */
async function publishService({ payload, req }: Args): Promise<number> {
  const { docs } = await payload.find({
    collection: 'services',
    where: { slug: { equals: AI_START_SLUG } },
    limit: 1,
    depth: 0,
    draft: true,
    req,
  })
  const existing = docs[0]
  if (existing?._status === 'published') return existing.id

  const highlights = await ensureServiceHighlightMedia(payload, req, aiStartHighlights)
  const content = (locale: Locale, id?: number) => ({
    ...aiStartService(locale, id),
    heroFeatures: highlights.map(({ mediaId, [locale]: label }) => ({ label, image: mediaId })),
  })
  if (!existing) return (await publishSeedService(payload, content, req)).id

  const options = { collection: 'services', id: existing.id, depth: 0, req } as const
  const german = await payload.update({
    ...options,
    locale: 'de',
    data: { ...content('de', existing.id), _status: 'published' } as never,
  })
  await payload.update({
    ...options,
    locale: 'en',
    data: { ...(withRowIds(german, content('en', existing.id)) as object), _status: 'published' } as never,
  })
  return existing.id
}

/** The list with the new link after the chat assistant, or the same list when it has no place there. */
function withLink<T extends LinkRow>(rows: T[] | null | undefined, chatId: number, id: number, label: string) {
  const at = rows?.findIndex(({ link }) => link?.service === chatId) ?? -1
  if (!rows || at < 0 || rows.length >= MAX_MENU_LINKS || rows.some(({ link }) => link?.service === id)) return rows
  const row = { ...rows[at], id: undefined, label, link: { ...rows[at].link, service: id } } as T
  return [...rows.slice(0, at + 1), row, ...rows.slice(at + 1)]
}

/** Adds the service to the menu and the footer, in both languages. */
async function addLinks({ payload, req }: Args, chatId: number, id: number) {
  const lists = {
    navbar: (doc: Navbar, label: string) => ({
      items: doc.items?.map((item) => ({ ...item, children: withLink(item.children, chatId, id, label) })),
    }),
    footer: (doc: Footer, label: string) => ({
      columns: doc.columns?.map((column) => ({ ...column, links: withLink(column.links, chatId, id, label) })),
    }),
  }
  for (const slug of ['navbar', 'footer'] as const) {
    const load = (locale: Locale) =>
      payload.findGlobal({ slug, locale, fallbackLocale: false, depth: 0, draft: true, req })
    const [german, english] = [await load('de'), await load('en')]
    if (german._status !== 'published') {
      payload.logger.warn(`Did not add the AI starter package to ${slug}: it has an unpublished draft.`)
      continue
    }
    const build = lists[slug] as (doc: unknown, label: string) => object
    const saved = await payload.updateGlobal({
      slug,
      locale: 'de',
      depth: 0,
      req,
      data: { ...build(german, aiStartSeed.de.title), _status: 'published' } as never,
    })
    // Rows are shared: the English update names the same new row.
    await payload.updateGlobal({
      slug,
      locale: 'en',
      req,
      data: { ...(withRowIds(saved, build(english, aiStartSeed.en.title)) as object), _status: 'published' } as never,
    })
  }
}

/**
 * Publishes the AI starter package, links it in the menu and the footer, and gives it the chat
 * assistant's place in the home page hero, which has room for six.
 */
export async function up(args: MigrateUpArgs): Promise<void> {
  if (await isEmptyWebsite(args.db)) return // a new database: `pnpm content:seed` writes the content
  await args.db.execute(sql`UPDATE "services" SET "show_in_hero" = false WHERE "slug" = ${CHAT_ASSISTANT_SLUG}`)
  await args.db.execute(
    sql`UPDATE "_services_v" SET "version_show_in_hero" = false WHERE "version_slug" = ${CHAT_ASSISTANT_SLUG}`,
  )
  const id = await publishService(args)
  const { docs } = await args.payload.find({
    collection: 'services',
    where: { slug: { equals: CHAT_ASSISTANT_SLUG } },
    limit: 1,
    depth: 0,
    select: { slug: true },
    req: args.req,
  })
  if (docs[0]) await addLinks(args, docs[0].id, id)
}

/** Takes the page off the website and puts the chat assistant back in the hero. Nothing is deleted. */
export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`UPDATE "services" SET "active" = false WHERE "slug" = ${AI_START_SLUG}`)
  await db.execute(sql`UPDATE "_services_v" SET "version_active" = false WHERE "version_slug" = ${AI_START_SLUG}`)
  await db.execute(sql`UPDATE "services" SET "show_in_hero" = true WHERE "slug" = ${CHAT_ASSISTANT_SLUG}`)
  await db.execute(
    sql`UPDATE "_services_v" SET "version_show_in_hero" = true WHERE "version_slug" = ${CHAT_ASSISTANT_SLUG}`,
  )
}
