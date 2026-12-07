import type { Bill } from '@/payload-types'
import { discountAmount, type DiscountTerms } from './discount'
import type { BillLabels } from './labels'
import { vatFor } from './pricing'
import type { AppliedDiscount, ChargeDiscount, VatRate } from './types'

const MAX_HOURS = 1000

export type BillLineInput = {
  title: string
  pricing: 'hourly' | 'fixed'
  hours?: number | null
  hourlyRate?: number | null
  amount?: number | null
}

/** A bill line has missing or invalid numbers. */
export class BillLineError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BillLineError'
  }
}

const isPositiveInteger = (value: number | null | undefined): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0

/** Net amount of one line in cents: hours × rate (rounded) or the fixed amount. */
export function lineTotal(line: BillLineInput): number {
  if (line.pricing === 'fixed') {
    if (!isPositiveInteger(line.amount))
      throw new BillLineError('Amount must be a positive whole number of cents')
    return line.amount
  }
  const { hours, hourlyRate } = line
  if (typeof hours !== 'number' || !Number.isFinite(hours) || hours <= 0 || hours > MAX_HOURS)
    throw new BillLineError(`Hours must be more than 0 and at most ${MAX_HOURS}`)
  if (Math.abs(hours * 100 - Math.round(hours * 100)) >= 1e-9)
    throw new BillLineError('Hours can have at most 2 decimals')
  if (!isPositiveInteger(hourlyRate))
    throw new BillLineError('Hourly rate must be a positive whole number of cents')
  return Math.round(hours * hourlyRate)
}

/**
 * Line totals, subtotal, discount, VAT (summed per line, half up; the discount counts as one
 * negative line) and total of a bill. A discount code comes off the net subtotal.
 */
export function billTotals(
  lines: BillLineInput[],
  vatRate: VatRate,
  discountTerms: DiscountTerms | null = null,
): {
  lineTotals: number[]
  subtotal: number
  discount: AppliedDiscount | null
  vat: number
  total: number
} {
  const lineTotals = lines.map(lineTotal)
  const subtotal = lineTotals.reduce((sum, value) => sum + value, 0)
  const discount = discountTerms
    ? { ...discountTerms, amount: discountAmount(subtotal, discountTerms) }
    : null
  const off = discount?.amount ?? 0
  const vat =
    lineTotals.reduce((sum, value) => sum + vatFor(value, vatRate), 0) - vatFor(off, vatRate)
  return { lineTotals, subtotal, discount, vat, total: subtotal - off + vat }
}

/** Reverse charge bills carry no VAT. */
export function billVatRate(vatMode: Bill['vatMode'], shopRate: VatRate): VatRate {
  if (vatMode === 'shop') return shopRate
  return vatMode === 'standard' ? 19 : 0
}

/** Line items for Stripe Checkout: every bill line plus VAT, or only the remaining amount once partly paid. */
export function billCharge(
  bill: {
    number: string
    lines: (BillLineInput & { lineTotal: number })[]
    vatRate: VatRate
    vat: number
    total: number
    amountPaid: number
    balanceDue: number
  },
  labels: BillLabels,
): { name: string; amount: number }[] {
  if (bill.amountPaid > 0)
    return [{ name: `${labels.remainingLabel} · ${bill.number}`, amount: bill.balanceDue }]
  const charge = bill.lines.map((line) => ({
    name:
      line.pricing === 'hourly'
        ? `${line.title} · ${labels.formatHours(line.hours ?? 0)} × ${labels.formatRate(line.hourlyRate ?? 0)}`
        : line.title,
    amount: line.lineTotal,
  }))
  if (bill.vat > 0) charge.push({ name: labels.vatLabel, amount: bill.vat })
  return charge
}

/**
 * The discount Stripe takes off a bill's lines (a one-time coupon), only while nothing is paid:
 * once partly paid, the one "Remaining amount" line already includes it.
 */
export function billDiscount(
  bill: { amountPaid: number; discount?: { code?: string | null; amount?: number | null } | null },
  labels: BillLabels,
): ChargeDiscount | null {
  const amount = bill.discount?.amount ?? 0
  if (bill.amountPaid > 0 || amount <= 0) return null
  return { name: `${labels.discountLabel} ${bill.discount?.code ?? ''}`.trim(), amount }
}
