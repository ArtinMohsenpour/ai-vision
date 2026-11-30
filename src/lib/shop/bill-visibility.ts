import type { Bill } from '@/payload-types'
import type { VatRate } from './types'

/** Stripe's smallest charge in cents (0,50 €). */
export const STRIPE_MINIMUM = 50

/** What the customer account says about a payment request. */
export type BillDisplayStatus =
  'open' | 'processing' | 'partly_paid' | 'paid' | 'refunded' | 'partially_refunded' | 'cancelled'

const pending = (bill: Bill) => Boolean(bill.payments?.some((p) => p.status === 'pending'))

/** Bills with checkout or payment activity are kept for reconciliation. */
export function billHasPaymentActivity(bill: Partial<Bill>): boolean {
  return Boolean(
    bill.payments?.length ||
    bill.manualPayments?.length ||
    (bill.amountPaid ?? 0) > 0 ||
    (bill.amountRefunded ?? 0) > 0 ||
    (bill.paymentStatus && bill.paymentStatus !== 'unpaid'),
  )
}

/**
 * The status shown to the customer. Money that arrived counts first: a payment for a cancelled
 * bill is real (the owner refunds it), so that bill shows as paid, then refunded. Customers never
 * see drafts; one maps to `open` only so that this stays total.
 */
export function billDisplayStatus(bill: Bill): BillDisplayStatus {
  switch (bill.paymentStatus) {
    case 'paid':
    case 'refunded':
    case 'partially_refunded':
      return bill.paymentStatus
  }
  if (bill.status === 'cancelled') return 'cancelled'
  if (pending(bill)) return 'processing'
  return bill.paymentStatus === 'deposit_paid' ? 'partly_paid' : 'open'
}

/**
 * The Pay button (and the checkout's own check): the bill is sent, at least Stripe's minimum is
 * due, and no bank payment is processing.
 */
export function billPayable(bill: Bill): boolean {
  return bill.status === 'sent' && (bill.balanceDue ?? 0) >= STRIPE_MINIMUM && !pending(bill)
}

/** Something is due but less than Stripe takes: the bill page says Rheino gets in touch instead. */
export function billBelowStripeMinimum(bill: Bill): boolean {
  const due = bill.balanceDue ?? 0
  return bill.status === 'sent' && due > 0 && due < STRIPE_MINIMUM && !pending(bill)
}

/**
 * The note on a cancelled bill: nothing is due, or, while money received on it (a late Stripe
 * payment) is not refunded yet, that Rheino refunds it. Null for a bill that is not cancelled.
 */
export function billCancelledNote(bill: Bill): 'cancelled' | 'cancelledRefund' | null {
  if (bill.status !== 'cancelled') return null
  return (bill.amountPaid ?? 0) > (bill.amountRefunded ?? 0) ? 'cancelledRefund' : 'cancelled'
}

export type BillPriceNote =
  | { kind: 'shop'; text: string }
  | { kind: 'reverseCharge' }
  | { kind: 'zero' }
  | { kind: 'vat'; rate: VatRate }

/**
 * The note under a bill's totals. A bill's VAT is frozen when it is sent, so the Shop settings
 * note (written for today's rate) is shown only while the shop still charges that rate; otherwise
 * the page names the bill's own rate. Reverse charge always has its own note.
 */
export function billPriceNote(
  bill: Pick<Bill, 'vatMode' | 'vatRate'>,
  settings: { vatRate: VatRate; priceNote: string },
): BillPriceNote {
  if (bill.vatMode === 'reverse_charge') return { kind: 'reverseCharge' }
  if (bill.vatMode === 'zero') return { kind: 'zero' }
  if (bill.vatMode === 'standard') return { kind: 'vat', rate: 19 }
  const rate: VatRate = bill.vatRate === 19 ? 19 : 0
  return settings.vatRate === rate
    ? { kind: 'shop', text: settings.priceNote }
    : { kind: 'vat', rate }
}

/**
 * After the redirect back from Stripe: true while the newest Stripe payment is still open or
 * processing, so the page keeps waiting for the webhook.
 */
export function billAwaitingStripe(bill: Bill): boolean {
  const latest = bill.payments?.at(-1)
  return latest?.status === 'open' || latest?.status === 'pending'
}

/** When the last Stripe or recorded bank payment arrived, or null without one. */
export function billPaidOn(bill: Bill): string | null {
  const dates = [
    ...(bill.payments ?? []).flatMap((p) => (p.status === 'paid' && p.paidAt ? [p.paidAt] : [])),
    ...(bill.manualPayments ?? []).map((p) => p.date),
  ]
  return dates.reduce<string | null>(
    (latest, date) => (latest === null || new Date(date) > new Date(latest) ? date : latest),
    null,
  )
}
