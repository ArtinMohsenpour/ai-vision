import type { Payload } from 'payload'

import { isSlug } from '@/fields/slug'
import type { Product } from '@/payload-types'
import type { VatRate } from './types'

/** One package as pages and checkout see it. `price` is net cents, per month or once. */
export type ProductPackage = {
  id: string
  name: string
  description: string
  includes: string[]
  billing: 'monthly' | 'once'
  price: number
  /** Ready in about so many working days (one-off packages). */
  days: number
  highlighted: boolean
}

export type ProductOffer = {
  slug: string
  title: string
  packages: ProductPackage[]
  /** Free months of a first subscription; 0 without one. */
  trialMonths: number
  needsSetup: boolean
  nextSteps: string
  contactNote: string
  vatRate: VatRate
  priceNote: string
  /** Online ordering is open. Prices show either way. */
  open: boolean
}

/** The packages customers can order now, in the owner's order. */
export function productPackages(product: Pick<Product, 'ordering' | 'state'>): ProductPackage[] {
  const { ordering, state } = product
  if (state !== 'available' || ordering?.mode !== 'order') return []
  return (ordering.packages ?? []).flatMap((row) => {
    const name = row.name?.trim()
    if (!row.id || !name || row.active === false) return []
    const price = row.price ?? 0
    if (!Number.isSafeInteger(price) || price < 1) return []
    return [
      {
        id: row.id,
        name,
        description: row.description?.trim() ?? '',
        includes: (row.includes ?? []).flatMap(({ text }) => (text ? [text] : [])),
        billing: row.billing,
        price,
        days: row.billing === 'once' ? (row.days ?? 0) : 0,
        highlighted: row.highlighted === true,
      },
    ]
  })
}

/** What a product page and its order page show, or null for a product that is on request only. */
export function productOffer(
  product: Product,
  settings: { vatRate: VatRate; priceNote: string; orderingEnabled: boolean },
): ProductOffer | null {
  const packages = productPackages(product)
  if (!packages.length) return null
  const { trialMonths, needsSetup, nextSteps, contactNote } = product.ordering!
  const trial = packages.some(({ billing }) => billing === 'monthly') ? (trialMonths ?? 0) : 0
  return {
    slug: product.slug,
    title: product.title,
    packages,
    trialMonths: trial,
    needsSetup: trial > 0 && needsSetup === true,
    nextSteps: nextSteps?.trim() ?? '',
    contactNote: contactNote?.trim() ?? '',
    vatRate: settings.vatRate,
    priceNote: settings.priceNote,
    open: settings.orderingEnabled,
  }
}

/** One package at today's published price, read fresh and never from the website cache. */
export async function findProductPackage(
  payload: Payload,
  slug: string,
  packageId: string,
  locale: 'de' | 'en',
) {
  if (!isSlug(slug)) return null
  const { docs } = await payload.find({
    collection: 'products',
    where: { and: [{ slug: { equals: slug } }, { _status: { equals: 'published' } }] },
    draft: false,
    overrideAccess: false,
    locale,
    fallbackLocale: 'de',
    depth: 0,
    limit: 1,
  })
  const product = docs[0]
  const entry = product && productPackages(product).find(({ id }) => id === packageId)
  return entry ? { product, entry } : null
}
