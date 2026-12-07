/** What the checkout and balance forms show after a failed attempt. Success redirects to Stripe. */
export type CheckoutError =
  | 'offerChanged'
  | 'orderingClosed'
  | 'termsRequired'
  | 'rateLimited'
  | 'unavailable'
  | 'notFound'
  | 'nothingDue'
  | 'discountInvalid'
  | 'discountNotStarted'
  | 'discountExpired'
  | 'discountUsed'

export type CheckoutState = { error?: CheckoutError }

/** The checkout message for a discount code that cannot be used. */
export function discountProblemError(
  problem: 'invalid' | 'notStarted' | 'expired' | 'used',
): CheckoutError {
  return problem === 'invalid'
    ? 'discountInvalid'
    : problem === 'notStarted'
      ? 'discountNotStarted'
      : problem === 'expired'
        ? 'discountExpired'
        : 'discountUsed'
}

/** The order page's check of a code, for display only: checkout checks it again. */
export type DiscountPreview =
  | { ok: true; code: string; percent: number; maxAmount: number | null }
  | { ok: false; error: CheckoutError }
