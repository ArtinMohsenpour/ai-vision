import type { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres'

import { TRY_ON_SLUG } from '../../scripts/seed/products'
import type { Product } from '../payload-types'

type Locale = 'de' | 'en'
type Packages = NonNullable<NonNullable<Product['ordering']>['packages']>
type Package = Packages[number]
/** One package: net cents per month, then name and description in both languages. */
type Step = { size: 'S' | 'M' | 'L' | 'XL'; price: number; de: [string, string]; en: [string, string] }

const SMALL = {
  de: 'Für den Anfang mit Ihren beliebtesten Modellen.',
  en: 'To start with your most popular models.',
}
const ONE_SHOP = { de: 'Für das Sortiment eines Ladens.', en: 'For the range of one shop.' }
const LARGE = { de: 'Für große Läden und mehrere Filialen.', en: 'For large shops and several branches.' }

const BEFORE: Step[] = [
  { size: 'S', price: 1000, de: ['Bis 20 Brillen', SMALL.de], en: ['Up to 20 frames', SMALL.en] },
  { size: 'M', price: 2000, de: ['Bis 100 Brillen', ONE_SHOP.de], en: ['Up to 100 frames', ONE_SHOP.en] },
  { size: 'XL', price: 15000, de: ['Bis 1.000 Brillen', LARGE.de], en: ['Up to 1,000 frames', LARGE.en] },
]
const AFTER: Step[] = [
  { size: 'S', price: 995, de: ['Bis 30 Brillen', SMALL.de], en: ['Up to 30 frames', SMALL.en] },
  {
    size: 'M',
    price: 2495,
    de: ['Bis 150 Brillen', 'Für eine gute Auswahl aus Ihrem Laden.'],
    en: ['Up to 150 frames', 'For a good selection from your shop.'],
  },
  { size: 'L', price: 4995, de: ['Bis 500 Brillen', ONE_SHOP.de], en: ['Up to 500 frames', ONE_SHOP.en] },
  { size: 'XL', price: 9900, de: ['Bis 1.000 Brillen', LARGE.de], en: ['Up to 1,000 frames', LARGE.en] },
]

const matches = (packages: Packages | null | undefined, steps: Step[], locale: Locale) =>
  packages?.length === steps.length &&
  packages.every(
    (entry, i) =>
      entry.price === steps[i].price &&
      entry.name === steps[i][locale][0] &&
      entry.description === steps[i][locale][1],
  )

/**
 * Moves the glasses try-on from one set of packages to another. A package of the same size keeps
 * its id, and running subscriptions keep the price they agreed to. A new size gets the included
 * points of the first package. Packages that were edited in the admin, or have an unpublished
 * draft, stay as they are.
 */
async function change({ payload, req }: MigrateUpArgs | MigrateDownArgs, from: Step[], to: Step[]) {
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
  if (!german || matches(german.ordering?.packages, to, 'de')) return // new website, or done already
  const english = await load('en')
  if (
    german._status !== 'published' ||
    !matches(german.ordering?.packages, from, 'de') ||
    !matches(english.ordering?.packages, from, 'en')
  ) {
    payload.logger.warn('Did not change the packages of the glasses try-on: they were edited.')
    return
  }
  const save = (product: Product, locale: Locale, saved?: Packages) => {
    const rows = product.ordering!.packages!
    const packages = to.map((step, i): Package => {
      const old = rows[from.findIndex(({ size }) => size === step.size)]
      const [name, description] = step[locale]
      return {
        ...(old ?? {
          // Languages share the rows of the packages: the second one names the new row of the first.
          id: saved?.[i].id,
          billing: 'monthly',
          includes: rows[0].includes?.map(({ text }) => ({ text })),
          highlighted: false,
          active: true,
        }),
        name,
        description,
        price: step.price,
      }
    })
    return payload.update({
      collection: 'products',
      id: product.id,
      locale,
      depth: 0,
      req,
      data: { ordering: { ...product.ordering, packages }, _status: 'published' },
    })
  }
  const saved = await save(german, 'de')
  await save(english, 'en', saved.ordering!.packages!)
}

/** 30 frames for €9.95, 150 for €24.95, 500 for €49.95 and 1,000 for €99 (before: 20, 100, 1,000). */
export const up = (args: MigrateUpArgs): Promise<void> => change(args, BEFORE, AFTER)

export const down = (args: MigrateDownArgs): Promise<void> => change(args, AFTER, BEFORE)
