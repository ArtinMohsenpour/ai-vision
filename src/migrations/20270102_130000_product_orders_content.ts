import type { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres'

import { richText } from '../../scripts/seed/lexical'
import { TRY_ON_PRICE_ANSWER, TRY_ON_SLUG, tryOnOrdering } from '../../scripts/seed/products'
import { withRowIds } from '../../scripts/seed/row-ids'
import type { Product } from '../payload-types'
import { isEmptyWebsite } from './data/empty-website'

type Locale = 'de' | 'en'
const QUESTION = { de: 'Was kostet es?', en: 'What does it cost?' }
/** The answer from before the packages; one the owner has rewritten stays. */
const ON_REQUEST = { de: 'Den Preis nennen wir Ihnen auf Anfrage.', en: 'We give you a price on request.' }

function withPriceAnswer(sections: Product['sections'], locale: Locale) {
  return sections?.map((section) => ({
    ...section,
    column1: {
      ...section.column1,
      content: section.column1?.content?.map((item) => ({
        ...item,
        faq: item.faq?.map((entry) =>
          entry.question === QUESTION[locale] && JSON.stringify(entry.answer).includes(ON_REQUEST[locale])
            ? { ...entry, answer: richText(TRY_ON_PRICE_ANSWER[locale]) }
            : entry,
        ),
      })),
    },
  }))
}

/** Gives the glasses try-on its packages, the free month and an answer that fits them. */
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  if (await isEmptyWebsite(db)) return // a new database: `pnpm content:seed` writes the content
  const load = async (locale: Locale) =>
    (
      await payload.find({
        collection: 'products',
        where: { slug: { equals: TRY_ON_SLUG } },
        locale,
        fallbackLocale: false,
        depth: 0,
        draft: true,
        limit: 1,
        req,
      })
    ).docs[0]
  const german = await load('de')
  if (!german || german.ordering?.mode === 'order') return
  if (german._status !== 'published') {
    payload.logger.warn('Did not add packages to the glasses try-on: it has an unpublished draft.')
    return
  }
  const english = await load('en')
  const options = { collection: 'products', id: german.id, depth: 0, req } as const
  const saved = await payload.update({
    ...options,
    locale: 'de',
    data: {
      ordering: tryOnOrdering('de'),
      sections: withPriceAnswer(german.sections, 'de'),
      _status: 'published',
    } as never,
  })
  // Packages are shared rows: the English update names the same ones.
  await payload.update({
    ...options,
    locale: 'en',
    data: {
      ...(withRowIds(saved, { ordering: tryOnOrdering('en') }) as object),
      ...(english.sections ? { sections: withPriceAnswer(english.sections, 'en') } : {}),
      _status: 'published',
    } as never,
  })
}

/** Nothing to undo here: undoing the schema migration removes the packages. */
export async function down(_args: MigrateDownArgs): Promise<void> {}
