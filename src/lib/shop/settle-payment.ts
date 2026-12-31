import type Stripe from 'stripe'

import type { Order } from '@/payload-types'
import type { PaymentEntry } from './types'

/** A stored Stripe payment of an order or a bill: the fields a Checkout Session event changes. */
type SettleablePayment = {
  checkoutSessionId?: string | null
  status: PaymentEntry['status']
  amount: number
  paymentIntentId?: string | null
  paidAt?: string | null
}

/**
 * Applies one Checkout Session event to one stored payment, the same way for orders and bills.
 * Only the payment of that session changes, and a `paid` payment never does; an `expired` one can
 * still become paid (the session completed while it was being expired). `confirmed` is true when
 * the money arrived with this event. The caller warns when Stripe charged a different amount.
 */
export function settlePayment<P extends SettleablePayment>(
  payment: P,
  event: Stripe.Event,
  session: Stripe.Checkout.Session,
  now: string,
): { payment: P; confirmed: boolean } {
  const unchanged = { payment, confirmed: false }
  if (payment.checkoutSessionId !== session.id || payment.status === 'paid') return unchanged
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
      // A bank payment (SEPA) completes the session before the money arrives.
      if (event.type === 'checkout.session.completed' && session.payment_status !== 'paid')
        return { payment: { ...payment, status: 'pending' }, confirmed: false }
      return {
        payment: {
          ...payment,
          status: 'paid',
          amount: session.amount_total ?? payment.amount,
          paymentIntentId:
            typeof session.payment_intent === 'string'
              ? session.payment_intent
              : (session.payment_intent?.id ?? null),
          paidAt: now,
        },
        confirmed: true,
      }
    case 'checkout.session.async_payment_failed':
      return { payment: { ...payment, status: 'failed' }, confirmed: false }
    case 'checkout.session.expired':
      return payment.status === 'pending'
        ? unchanged
        : { payment: { ...payment, status: 'expired' }, confirmed: false }
    default:
      return unchanged
  }
}

/** Stripe sends the refunded total so far, but not always in order: the higher total is the later. */
export const laterRefund = (stored: number | null | undefined, reported: number) =>
  Math.max(stored ?? 0, reported)

/** The billing details the customer entered on the Stripe page (the same group on orders and bills). */
export function billingFrom(session: Stripe.Checkout.Session): Order['billing'] {
  const details = session.customer_details
  if (!details) return undefined
  return {
    name: details.name ?? null,
    company: details.business_name ?? null,
    line1: details.address?.line1 ?? null,
    line2: details.address?.line2 ?? null,
    postalCode: details.address?.postal_code ?? null,
    city: details.address?.city ?? null,
    country: details.address?.country ?? null,
    vatId: details.tax_ids?.[0]?.value ?? null,
  }
}
