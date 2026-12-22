import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

import { CHAT_ASSISTANT_SLUG, chatAssistantHighlights } from '../lib/website/chat-assistant-highlights'
import { websitePages } from '../lib/pages'
import type { Service } from '../payload-types'
import { toChatOnly } from './data/chat-only-texts'
import { isEmptyWebsite } from './data/empty-website'
import { ensureServiceHighlightMedia } from './data/service-highlight-media'

type Locale = 'de' | 'en'
type Args = Pick<MigrateUpArgs, 'payload' | 'req'>
type Row = Record<string, unknown>

const OLD_SLUG = 'ki-telefon-und-chat-assistenten'
const PHONE_EXTRA = 'KI-Telefonassistent'
const locales = ['de', 'en'] as const

/** Highlights whose illustration shows a telephone: old file, old labels, and what replaces them. */
const phoneHighlights = [
  ['rheino-highlight-around-the-clock.webp', 'Rund um die Uhr erreichbar', 'Available around the clock', 0],
  ['rheino-highlight-phone-and-chat.webp', 'Telefon und Chat', 'Phone and chat', 1],
  ['rheino-highlight-callback-requests.webp', 'Rückrufwünsche', 'Callback requests', 4],
] as const

/** Renames the address everywhere, drafts and versions included, without publishing anything. */
async function renameSlug(db: MigrateUpArgs['db'], from: string, to: string) {
  await db.execute(sql`UPDATE "services" SET "slug" = ${to} WHERE "slug" = ${from}`)
  await db.execute(sql`UPDATE "_services_v" SET "version_slug" = ${to} WHERE "version_slug" = ${from}`)
}

const changedFields = (doc: Row, fields: readonly string[]) =>
  Object.fromEntries(
    fields.flatMap((field) => {
      const next = toChatOnly(doc[field])
      return next === doc[field] ? [] : [[field, next]]
    }),
  )

async function updateAssistant({ payload, req }: Args) {
  const { docs } = await payload.find({
    collection: 'services',
    where: { slug: { equals: CHAT_ASSISTANT_SLUG } },
    limit: 1,
    depth: 0,
    select: { slug: true },
    req,
  })
  if (!docs[0]) return
  const id = docs[0].id
  const load = (locale: Locale) =>
    payload.findByID({ collection: 'services', id, locale, fallbackLocale: false, depth: 0, draft: true, req })
  const german = await load('de')
  if (german._status !== 'published') {
    payload.logger.warn('Kept the texts of the chat assistant service because it has an unpublished draft.')
    return
  }

  const media = await ensureServiceHighlightMedia(payload, req, chatAssistantHighlights)
  const old = await payload.find({
    collection: 'media',
    where: { filename: { in: phoneHighlights.map(([filename]) => filename) } },
    limit: phoneHighlights.length,
    depth: 0,
    select: { filename: true },
    req,
  })
  const replacements = new Map(
    old.docs.map(({ id: mediaId, filename }) => {
      const [, de, en, index] = phoneHighlights.find(([name]) => name === filename)!
      return [mediaId, { old: { de, en }, next: media[index] }]
    }),
  )
  // Edited labels stay; the telephone picture goes in any case.
  const imagesById = new Map(
    (german.heroFeatures ?? []).flatMap(({ id: rowId, image }) => {
      const found = typeof image === 'number' ? replacements.get(image) : undefined
      return rowId && found ? [[rowId, found] as const] : []
    }),
  )
  const heroFeatures = (service: Service, locale: Locale) =>
    service.heroFeatures?.map((row) => {
      const found = row.id ? imagesById.get(row.id) : undefined
      if (!found) return row
      return {
        ...row,
        image: found.next.mediaId,
        label: row.label === found.old[locale] ? found.next[locale] : row.label,
      }
    })

  // An extra that a past order points to is only switched off, so that order keeps its details.
  const extras = german.ordering?.extras ?? []
  const phoneExtra = extras.find(({ title }) => title === PHONE_EXTRA)
  const ordered = phoneExtra?.id
    ? await payload.count({ collection: 'orders', where: { 'snapshot.extras.extraId': { equals: phoneExtra.id } }, req })
    : { totalDocs: 0 }
  const remainingExtras = ordered.totalDocs
    ? extras.map((extra) => (extra === phoneExtra ? { ...extra, active: false } : extra))
    : extras.filter((extra) => extra !== phoneExtra)

  for (const locale of locales) {
    const service = locale === 'de' ? german : await load('en')
    await payload.update({
      collection: 'services',
      id,
      locale,
      req,
      data: {
        ...changedFields(service as unknown as Row, ['title', 'summary', 'keyPoints', 'sections', 'seo']),
        heroFeatures: heroFeatures(service, locale),
        // Extras are shared by both languages: removing the row once is enough.
        ...(locale === 'de' && phoneExtra ? { ordering: { ...service.ordering, extras: remainingExtras } } : {}),
        _status: 'published',
      } as never,
    })
  }
}

/** Pages, navigation and footer. Pending drafts stay as they are. */
async function updateGlobals({ payload, req }: Args) {
  const globals = [
    ...websitePages.map(({ slug }) => ({ slug, fields: ['title', 'subtitle', 'sections', 'seo'] })),
    { slug: 'navbar' as const, fields: ['items'] },
    { slug: 'footer' as const, fields: ['columns'] },
  ]
  for (const { slug, fields } of globals) {
    for (const locale of locales) {
      const doc = await payload.findGlobal({ slug, locale, fallbackLocale: false, depth: 0, draft: true, req })
      const data = changedFields(doc as unknown as Row, fields)
      if (!Object.keys(data).length) continue
      if (doc._status !== 'published') {
        payload.logger.warn(`Kept the phone assistant texts in ${slug} (${locale}): it has an unpublished draft.`)
        continue
      }
      await payload.updateGlobal({ slug, locale, req, data: { ...data, _status: 'published' } as never })
    }
  }
}

/**
 * The studio no longer offers phone or voice assistants, only the chat assistant. Renames the
 * service and its address, removes the phone extra and the telephone pictures, and rewrites the
 * starter texts that mention it. Edited texts stay. Each write keeps a restorable Payload version.
 */
export async function up(args: MigrateUpArgs): Promise<void> {
  if (await isEmptyWebsite(args.db)) return // a new database: `pnpm content:seed` writes the content
  await renameSlug(args.db, OLD_SLUG, CHAT_ASSISTANT_SLUG)
  await updateAssistant(args)
  await updateGlobals(args)
}

/** Restores the address. Earlier texts are in each document's Versions tab. */
export async function down({ db }: MigrateDownArgs): Promise<void> {
  await renameSlug(db, CHAT_ASSISTANT_SLUG, OLD_SLUG)
}
