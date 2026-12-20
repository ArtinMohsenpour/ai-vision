import type { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres'

import { openLayouts } from '../lib/website/open-layouts'
import { isEmptyWebsite } from './data/empty-website'

type Args = Pick<MigrateUpArgs, 'payload' | 'req'>

/**
 * Service pages without the card overload: card grids become open columns, use-case cards the
 * highlighted list and timelines the numbered flow (src/lib/website/open-layouts.ts). Only the
 * layout fields change; texts stay as they are. Services with a pending draft are left alone. Each
 * write keeps a restorable Payload version.
 */
async function relayout({ payload, req }: Args, toOpen: boolean) {
  const { docs } = await payload.find({ collection: 'services', limit: 100, depth: 0, select: { slug: true }, req })
  for (const { id } of docs) {
    for (const locale of ['de', 'en'] as const) {
      const service = await payload.findByID({ collection: 'services', id, locale, fallbackLocale: false, depth: 0, draft: true, req })
      if (service._status !== 'published' || !service.sections?.length) continue
      const sections = openLayouts(service.sections, toOpen)
      if (sections.every((section, index) => section === service.sections![index])) continue
      await payload.update({
        collection: 'services',
        id,
        locale,
        req,
        data: { sections, _status: 'published' } as never,
      })
    }
  }
}

export async function up(args: MigrateUpArgs): Promise<void> {
  if (await isEmptyWebsite(args.db)) return // a new database: `pnpm content:seed` writes the content
  await relayout(args, true)
}

/** Back to card grids, use-case cards and timelines. */
export async function down(args: MigrateDownArgs): Promise<void> {
  await relayout(args, false)
}
