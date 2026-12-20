import type { Payload } from 'payload'

import { authTransaction } from '@/lib/customer-auth/transaction'
import {
  lockMaintenance,
  maintenanceProjection,
  orderTarget,
  writeMaintenance,
} from './maintenance'
import { germanVatRate } from './maintenance-checkout'
import { stripeClient } from './stripe'

/** Only a delivered, fully paid project with explicit off-session consent can start this way. */
export async function startAuthorizedProjectMaintenance(payload: Payload, id: number) {
  const stripe = stripeClient()
  if (!stripe) return false
  return authTransaction(payload, async (req) => {
    await lockMaintenance(req, id)
    const order = await payload.findByID({ collection: 'orders', id, req, depth: 0 })
    const target = orderTarget(order)
    const stored = target.billing
    if (
      !target.canStart ||
      !target.offer ||
      !stored?.authorizedAt ||
      stored.status !== 'authorized' ||
      stored.subscriptionId
    )
      return false

    const payment = order.payments?.find(
      (entry) => entry.status === 'paid' && (entry.kind === 'full' || entry.kind === 'deposit'),
    )
    const { stripeCustomerId } = await payload.findByID({
      collection: 'customers',
      id: target.customerId,
      req,
      depth: 0,
      select: { stripeCustomerId: true },
    })
    const intent =
      payment?.paymentIntentId && (await stripe.paymentIntents.retrieve(payment.paymentIntentId))
    if (
      !stripeCustomerId ||
      !intent ||
      intent.setup_future_usage !== 'off_session' ||
      intent.customer !== stripeCustomerId ||
      typeof intent.payment_method !== 'string' ||
      intent.status !== 'succeeded'
    ) {
      await writeMaintenance(req, target.ref, { ...stored, status: 'needs_setup' })
      return true
    }
    const attempt = `order-${id}-authorized-v1`
    // If Stripe completed the previous request but the database did not commit, adopt it.
    for await (const existing of stripe.subscriptions.list({
      customer: stripeCustomerId,
      status: 'all',
      expand: ['data.latest_invoice'],
    })) {
      if (
        existing.metadata.maintenanceAttempt === attempt &&
        existing.metadata.maintenanceOrder === String(id)
      ) {
        await writeMaintenance(
          req,
          target.ref,
          maintenanceProjection(existing, { ...stored, attempt, consentedAt: stored.authorizedAt }),
        )
        return true
      }
    }

    const taxRate = target.offer.vatRate ? await germanVatRate(stripe) : null
    const productId = `rheino-authorized-maintenance-${id}`
    const product = await stripe.products.retrieve(productId).catch((error: unknown) => {
      if (
        typeof error === 'object' &&
        error &&
        'code' in error &&
        error.code === 'resource_missing'
      )
        return null
      throw error
    })
    if (!product)
      await stripe.products.create(
        { id: productId, name: target.name },
        { idempotencyKey: productId },
      )
    const subscription = await stripe.subscriptions.create(
      {
        customer: stripeCustomerId,
        default_payment_method: intent.payment_method,
        billing_cycle_anchor_config: { day_of_month: 1, hour: 0, minute: 0, second: 0 },
        collection_method: 'charge_automatically',
        payment_behavior: 'allow_incomplete',
        off_session: true,
        ...(taxRate ? { default_tax_rates: [taxRate] } : {}),
        items: [
          {
            price_data: {
              product: productId,
              currency: 'eur',
              recurring: { interval: 'month' },
              unit_amount: target.offer.net,
            },
          },
        ],
        metadata: { maintenanceOrder: String(id), maintenanceAttempt: attempt },
        expand: ['latest_invoice'],
      },
      { idempotencyKey: attempt },
    )
    await writeMaintenance(
      req,
      target.ref,
      maintenanceProjection(subscription, { ...stored, attempt, consentedAt: stored.authorizedAt }),
    )
    return true
  })
}
