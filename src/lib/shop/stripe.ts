import Stripe from 'stripe'

import type { ChargeDiscount, CheckoutReference, PaymentKind } from './types'

export type CheckoutSessionInput = {
  stripeCustomerId: string
  saveForMaintenance?: boolean
  lines: { name: string; amount: number }[]
  /** Taken off the lines as a one-time coupon, so Stripe shows the discount and charges our total. */
  discount?: ChargeDiscount | null
  reference: CheckoutReference
  /** `bill` for a bill; a payment kind for an order. */
  kind: PaymentKind | 'bill'
  locale: 'de' | 'en'
  successUrl: string
  cancelUrl: string
  /** Unix seconds. */
  expiresAt: number
}

/** The Stripe calls the shop needs. Tests use a fake; production uses the Stripe SDK. */
export interface StripeGateway {
  ensureCustomer(input: {
    email: string
    name: string
    customerId: number
    existing: string | null
  }): Promise<string>
  createCheckoutSession(
    input: CheckoutSessionInput,
    idempotencyKey: string,
  ): Promise<{ id: string; url: string; expiresAt: number }>
  /** Closes an open Checkout Session; an already expired or completed one is left as it is. */
  expireCheckoutSession(sessionId: string): Promise<void>
}

/**
 * What a session carries to find its order or bill again: `client_reference_id` and the metadata
 * stored on the session and its payment intent. Order values are unchanged since before bills.
 */
export function sessionReference({
  reference,
  kind,
}: Pick<CheckoutSessionInput, 'reference' | 'kind'>): {
  clientReferenceId: string
  metadata: Record<string, string>
} {
  const id = String(reference.id)
  return reference.type === 'bill'
    ? { clientReferenceId: `bill-${id}`, metadata: { billId: id, kind: 'bill' } }
    : { clientReferenceId: id, metadata: { orderId: id, kind } }
}

let cached: { key: string; client: Stripe } | null = null
let warned = false

/** Test keys only until the business registration (PLAN.md §5). */
export function stripeClient(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY
  if (!key?.startsWith('sk_test_')) {
    if (key && !warned) {
      warned = true
      console.error('Stripe checkout disabled: test keys only until launch')
    }
    return null
  }
  if (cached?.key !== key)
    cached = { key, client: new Stripe(key, { maxNetworkRetries: 2, timeout: 20_000 }) }
  return cached.client
}

export function stripeGateway(): StripeGateway | null {
  const stripe = stripeClient()
  if (!stripe) return null
  return {
    async ensureCustomer({ email, name, customerId, existing }) {
      if (existing) return existing
      const created = await stripe.customers.create(
        { email, name, metadata: { rheinoCustomerId: String(customerId) } },
        { idempotencyKey: `customer-${customerId}` },
      )
      return created.id
    },
    async createCheckoutSession(input, idempotencyKey) {
      const { clientReferenceId, metadata } = sessionReference(input)
      // One coupon per session: the exact net discount, usable once. The same idempotency key
      // returns the same coupon when a failed session is retried.
      const coupon = input.discount?.amount
        ? await stripe.coupons.create(
            {
              amount_off: input.discount.amount,
              currency: 'eur',
              duration: 'once',
              max_redemptions: 1,
              name: input.discount.name.slice(0, 40),
              metadata,
            },
            { idempotencyKey: `${idempotencyKey}-discount` },
          )
        : null
      const session = await stripe.checkout.sessions.create(
        {
          mode: 'payment',
          currency: 'eur',
          customer: input.stripeCustomerId,
          customer_update: { name: 'auto', address: 'auto' },
          billing_address_collection: 'required',
          tax_id_collection: { enabled: true },
          line_items: input.lines.map((line) => ({
            quantity: 1,
            price_data: {
              currency: 'eur',
              unit_amount: line.amount,
              product_data: { name: line.name },
            },
          })),
          ...(coupon ? { discounts: [{ coupon: coupon.id }] } : {}),
          client_reference_id: clientReferenceId,
          metadata,
          payment_intent_data: { metadata, ...(input.saveForMaintenance ? { setup_future_usage: 'off_session' } : {}) },
          locale: input.locale,
          expires_at: input.expiresAt,
          success_url: input.successUrl,
          cancel_url: input.cancelUrl,
        },
        { idempotencyKey },
      )
      if (!session.url) throw new Error('Stripe returned a Checkout Session without a URL')
      return { id: session.id, url: session.url, expiresAt: session.expires_at }
    },
    async expireCheckoutSession(sessionId) {
      try {
        await stripe.checkout.sessions.expire(sessionId)
      } catch (error) {
        // Stripe refuses to expire a session that is no longer open; that is the goal anyway.
        if (!(error instanceof Stripe.errors.StripeInvalidRequestError)) throw error
        const session = await stripe.checkout.sessions.retrieve(sessionId)
        if (session.status === 'open') throw error
      }
    },
  }
}

/**
 * Verifies a webhook's signature on the raw body. Throws on a missing or wrong signature, a
 * missing secret, or a live-mode event while Stripe is in test mode.
 */
export function verifyStripeEvent(rawBody: string, signature: string | null): Stripe.Event {
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  if (!secret || !signature) throw new Error('Missing Stripe webhook signature or secret')
  const event = Stripe.webhooks.constructEvent(rawBody, signature, secret)
  if (event.livemode) throw new Error('Live Stripe events are not accepted before launch')
  return event
}
