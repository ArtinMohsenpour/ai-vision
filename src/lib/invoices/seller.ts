import type { Payload, PayloadRequest } from 'payload'

import type { Seller } from './types'

/** Shop settings → Invoice details a valid invoice cannot do without. */
const REQUIRED = ['legalName', 'street', 'postalCode', 'city', 'country', 'email', 'iban'] as const

export type SellerSettings = {
  seller: Seller
  prefix: string
  firstNumber: number
  invoicingSince: string | null
}

const text = (value: string | null | undefined) => value?.trim() || null

/** The required Invoice details still empty (a tax number or VAT ID counts as `taxNumber`). */
export function missingSellerFields(
  details: Partial<Record<(typeof REQUIRED)[number] | 'taxNumber' | 'vatId', string | null>>,
): string[] {
  const missing: string[] = REQUIRED.filter((key) => !text(details[key]))
  if (!text(details.taxNumber) && !text(details.vatId)) missing.push('taxNumber')
  return missing
}

/**
 * The seller printed on invoices, or the names of the missing required fields (a tax number or
 * VAT ID counts as `taxNumber`). Read as the system: these fields are admin-only.
 */
export async function readSeller(
  payload: Payload,
  req?: PayloadRequest,
): Promise<SellerSettings | { missing: string[] }> {
  const settings = await payload.findGlobal({
    slug: 'shop-settings',
    depth: 0,
    overrideAccess: true,
    req,
  })
  const details = settings.invoice ?? {}
  const missing = missingSellerFields(details)
  if (missing.length) return { missing }
  return {
    seller: {
      legalName: text(details.legalName)!,
      street: text(details.street)!,
      postalCode: text(details.postalCode)!,
      city: text(details.city)!,
      country: text(details.country)!,
      email: text(details.email)!,
      phone: text(details.phone),
      website: text(details.website),
      taxNumber: text(details.taxNumber),
      vatId: text(details.vatId),
      bankName: text(details.bankName),
      iban: text(details.iban)!.replace(/\s+/g, ''),
      bic: text(details.bic),
      footerNote: text(details.footerNote),
      smallBusiness: details.smallBusiness !== false,
    },
    prefix: text(details.numberPrefix) ?? 'RE',
    firstNumber:
      typeof details.firstNumber === 'number' && details.firstNumber >= 1 ? details.firstNumber : 1,
    invoicingSince: details.invoicingSince ?? null,
  }
}
