import type { VatRate } from '@/lib/shop/types'

/*
 * The invoice snapshot (`invoices.data`): everything printed, stored when the invoice is issued and
 * never changed. Texts the template adds (titles, notes) depend only on these values and the
 * locale, so the PDF can always be drawn again from this data. Amounts are integer cents.
 */

export type InvoiceKind = 'invoice' | 'deposit' | 'final'

export type Amounts = { net: number; vat: number; gross: number }

export type Seller = {
  legalName: string
  street: string
  postalCode: string
  city: string
  country: string
  email: string
  phone: string | null
  website: string | null
  taxNumber: string | null
  vatId: string | null
  bankName: string | null
  iban: string
  bic: string | null
  footerNote: string | null
  smallBusiness: boolean
}

export type Buyer = {
  name: string
  company: string | null
  /** Street lines, then "postal code city", then the country unless Germany. */
  address: string[]
  vatId: string | null
  /** `K-<customer ID padded to 4>`. */
  customerNumber: string
}

/** Calendar days in Berlin ("YYYY-MM-DD"). */
export type ServiceDate =
  | { kind: 'period'; from: string; until: string }
  | { kind: 'prepaid'; until: string }
  | { kind: 'invoiceDate' }

/** A billed line: fixed (hours and rate null) or hours × hourly rate. */
export type InvoiceLine = { title: string; hours: number | null; rate: number | null; net: number }

/** Billed after launch, never part of an invoice's totals. */
export type RecurringItem =
  | { kind: 'answer'; title: string; amount: number; interval: 'month' | 'year' }
  | { kind: 'maintenance'; plan: 'basic' | 'plus'; amount: number; interval: 'month' }

/** The order or bill an invoice is for, independent of the payment. */
export type DocumentParts = {
  reference: { type: 'order' | 'bill'; number: string; title: string; date: string }
  lines: InvoiceLine[]
  discount: { code: string; percent: number; amount: number } | null
  recurring: RecurringItem[]
  vatRate: VatRate
  reverseCharge: boolean
  /** The whole document after the discount. */
  document: Amounts
  depositPercent: number | null
}

export type TaxNote = 'smallBusiness' | 'reverseCharge' | null

export type Deduction = { number: string; issuedAt: string; amounts: Amounts }

export type InvoiceData = DocumentParts & {
  version: 1
  kind: InvoiceKind
  number: string
  testMode: boolean
  locale: 'de' | 'en'
  issuedAt: string
  paidAt: string
  paymentMethod: 'stripe' | 'bank_transfer' | 'other'
  seller: Seller
  buyer: Buyer
  taxNote: TaxNote
  /** Earlier invoices of the same document, deducted on a final invoice. */
  deductions: Deduction[]
  /** This invoice: the payment it is for. */
  due: Amounts
  serviceDate: ServiceDate
}
