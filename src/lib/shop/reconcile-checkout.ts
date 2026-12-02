import type { Payload } from 'payload'
import type Stripe from 'stripe'

import type { Bill, Order } from '@/payload-types'
import { stripeClient } from './stripe'
import { handleStripeEvent } from './webhook'

type PaymentRecord = Pick<Order | Bill, 'id' | 'payments'>

export async function reconcileCheckout(
  payload: Payload,
  kind: 'order' | 'bill',
  record: PaymentRecord,
) {
  const stripe = stripeClient()
  if (!stripe) return false
  let updated = false
  for (const payment of (record.payments ?? []).slice(-3)) {
    if (!payment.checkoutSessionId || (payment.status !== 'open' && payment.status !== 'pending'))
      continue
    try {
      const session = await stripe.checkout.sessions.retrieve(
        payment.checkoutSessionId,
        {},
        {
          timeout: 5000,
          maxNetworkRetries: 0,
        },
      )
      const owner = kind === 'order' ? session.metadata?.orderId : session.metadata?.billId
      if (session.mode !== 'payment' || session.livemode || owner !== String(record.id)) continue
      const type =
        session.payment_status === 'paid' && session.status === 'complete'
          ? 'checkout.session.async_payment_succeeded'
          : session.status === 'complete' && payment.status === 'open'
            ? 'checkout.session.completed'
            : session.status === 'expired' && payment.status === 'open'
              ? 'checkout.session.expired'
              : null
      if (type) {
        const event: Stripe.Event = {
          object: 'event',
          api_version: null,
          created: Math.floor(Date.now() / 1000),
          pending_webhooks: 0,
          request: null,
          id: `rheino-reconcile:${session.id}:${type}`,
          type,
          livemode: false,
          data: { object: session },
        }
        if ((await handleStripeEvent(payload, event)) === 'processed') updated = true
      }
    } catch (error) {
      payload.logger.warn(
        { err: error, kind, id: record.id },
        'Stripe checkout reconciliation could not finish',
      )
    }
  }
  return updated
}

export async function reconcileCheckoutList(
  payload: Payload,
  kind: 'order' | 'bill',
  records: PaymentRecord[],
) {
  const unsettled = records
    .filter(({ payments }) =>
      payments?.some(
        ({ status, checkoutSessionId }) =>
          checkoutSessionId && (status === 'open' || status === 'pending'),
      ),
    )
    .slice(0, 6)
  return (
    await Promise.all(unsettled.map((record) => reconcileCheckout(payload, kind, record)))
  ).some(Boolean)
}
