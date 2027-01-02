import type { CheckoutError } from './checkout-state'
import type { TrialCodeProblem } from './trial-codes'

/** What the order page of a product shows after a failed attempt. Success redirects to Stripe. */
export type ProductOrderError =
  | 'offerChanged'
  | 'orderingClosed'
  | 'termsRequired'
  | 'rateLimited'
  | 'unavailable'
  | 'alreadySubscribed'
  /** The customer had the free months of this product before. */
  | 'trialUsed'
  | 'codeInvalid'
  | 'codeNotStarted'
  | 'codeExpired'
  | 'codeUsed'

export type ProductOrderState = { error?: ProductOrderError }

/** A checked code, for display only: free months, or a percentage off a one-off price. */
export type ProductCodePreview =
  | { ok: true; kind: 'trial'; code: string; months: number }
  | { ok: true; kind: 'discount'; code: string; percent: number; maxAmount: number | null }
  | { ok: false; error: ProductOrderError }

export const trialCodeError = (problem: TrialCodeProblem): ProductOrderError =>
  ({ invalid: 'codeInvalid', notStarted: 'codeNotStarted', expired: 'codeExpired', used: 'codeUsed' } as const)[
    problem
  ]

/** The messages of a one-off order in the words of this page. */
export function orderError(error: CheckoutError): ProductOrderError {
  switch (error) {
    case 'discountInvalid':
      return 'codeInvalid'
    case 'discountNotStarted':
      return 'codeNotStarted'
    case 'discountExpired':
      return 'codeExpired'
    case 'discountUsed':
      return 'codeUsed'
    case 'notFound':
    case 'nothingDue':
      return 'unavailable'
    default:
      return error
  }
}
