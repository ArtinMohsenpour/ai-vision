import { isDeepStrictEqual } from 'node:util'
import {
  commitTransaction,
  createLocalReq,
  initTransaction,
  killTransaction,
  type Payload,
} from 'payload'

import type { WebsitePageSlug } from '../../src/lib/pages'
import { contentValues } from './compare'
import { withRowIds } from './row-ids'

const locales = ['de', 'en'] as const
type Locale = (typeof locales)[number]
type PageContent = (locale: Locale) => Record<string, unknown>

/**
 * Publishes new starter content for a page global in both languages, but only while the page is
 * still exactly its original publication (no edits, no pending draft). Returns whether it did.
 */
export async function upgradePage(
  payload: Payload,
  slug: WebsitePageSlug,
  original: PageContent,
  next: PageContent,
) {
  const req = await createLocalReq({}, payload)
  await initTransaction(req)
  try {
    const options = { slug, depth: 0, fallbackLocale: false, req } as const
    let untouched = true
    for (const locale of locales) {
      // Payload sets req.locale during each operation, so use the transaction request serially.
      const published = await payload.findGlobal({ ...options, locale })
      const latest = await payload.findGlobal({ ...options, locale, draft: true })
      const { title, eyebrow, subtitle, sections, actions, seo, _status } = published
      untouched =
        untouched &&
        _status === 'published' &&
        isDeepStrictEqual(published, latest) &&
        isDeepStrictEqual(
          contentValues({ title, eyebrow, subtitle, sections, actions, seo }),
          contentValues(original(locale)),
        )
    }
    if (!untouched) {
      await killTransaction(req)
      return false
    }
    const german = await payload.updateGlobal({
      ...options,
      locale: 'de',
      data: { ...next('de'), _status: 'published' } as never,
    })
    // Actions share their row ids across languages; sections are localized.
    await payload.updateGlobal({
      ...options,
      locale: 'en',
      data: { ...(withRowIds(german, next('en')) as object), _status: 'published' } as never,
    })
    await commitTransaction(req)
    return true
  } catch (error) {
    await killTransaction(req)
    throw error
  }
}
