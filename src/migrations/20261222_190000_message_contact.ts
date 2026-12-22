import type { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres'

import { websitePages } from '../lib/pages'
import { isEmptyWebsite } from './data/empty-website'
import { toMessageContact } from './data/message-contact-texts'

/**
 * The pages offered to talk by phone. The studio takes messages and arranged video calls only.
 * Edited texts and pages with an unpublished draft stay as they are.
 */
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  if (await isEmptyWebsite(db)) return // a new database: `pnpm content:seed` writes the content
  for (const { slug } of websitePages) {
    for (const locale of ['de', 'en'] as const) {
      const doc = await payload.findGlobal({ slug, locale, fallbackLocale: false, depth: 0, draft: true, req })
      const sections = toMessageContact(doc.sections)
      if (sections === doc.sections) continue
      if (doc._status !== 'published') {
        payload.logger.warn(`Kept the phone contact texts in ${slug} (${locale}): it has an unpublished draft.`)
        continue
      }
      await payload.updateGlobal({ slug, locale, req, data: { sections, _status: 'published' } as never })
    }
  }
}

/** Nothing to undo in the schema. Earlier texts are in each page's Versions tab. */
export async function down(_args: MigrateDownArgs): Promise<void> {}
