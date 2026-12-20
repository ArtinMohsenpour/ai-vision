/**
 * Discount codes: the rules shared by the admin, the server and the order page (display only).
 * Amounts are integer cents. A discount is a percentage of the net amount, never more than 50 %,
 * optionally capped at a net amount.
 */

/** The highest percentage a code may give. The admin, the server and the database refuse more. */
export const MAX_DISCOUNT_PERCENT = 50

/** 3–24 characters: letters, digits, "-" and "_", stored in capitals ("SOMMER10"). */
export const DISCOUNT_CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{2,23}$/

export type DiscountTerms = {
  code: string
  percent: number
  /** Net cents; null = no limit. */
  maxAmount: number | null
}

/** The code as stored (trimmed, capitals), or null when it cannot be a code. */
export function normalizeDiscountCode(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const code = value.trim().toUpperCase()
  return DISCOUNT_CODE_PATTERN.test(code) ? code : null
}

/** A whole percentage from 1 to 50. */
export function isDiscountPercent(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= MAX_DISCOUNT_PERCENT
  )
}

/**
 * The net discount on a net amount: the percentage rounded half up to whole cents, at most the
 * cap and never more than the amount. Throws for terms outside the rules, so a tampered or broken
 * record can never give more than 50 %.
 */
export function discountAmount(net: number, terms: Pick<DiscountTerms, 'percent' | 'maxAmount'>) {
  if (!isDiscountPercent(terms.percent))
    throw new RangeError(`A discount must be 1–${MAX_DISCOUNT_PERCENT} %, got ${terms.percent}`)
  if (terms.maxAmount !== null && !(Number.isSafeInteger(terms.maxAmount) && terms.maxAmount > 0))
    throw new RangeError(`A discount limit must be a positive amount, got ${terms.maxAmount}`)
  if (!Number.isSafeInteger(net) || net <= 0) return 0
  const amount = Math.round((net * terms.percent) / 100)
  return Math.min(amount, terms.maxAmount ?? amount, net)
}

const berlin = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Berlin',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** The calendar day in Berlin as "YYYY-MM-DD". */
export function berlinDay(value: Date | string): string {
  return berlin.format(typeof value === 'string' ? new Date(value) : value)
}

export type DiscountWindow = 'notStarted' | 'running' | 'ended'

/** Codes run from the start of their first day to the end of their last day, Berlin time. */
export function discountWindow(
  code: { startsAt: string; endsAt: string },
  now: Date,
): DiscountWindow {
  const today = berlinDay(now)
  if (today < berlinDay(code.startsAt)) return 'notStarted'
  if (today > berlinDay(code.endsAt)) return 'ended'
  return 'running'
}
