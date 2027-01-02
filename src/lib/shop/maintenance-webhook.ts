import type { PayloadRequest } from 'payload'
import type Stripe from 'stripe'

import { syncMaintenanceCheckout } from './maintenance-checkout'
import {
  invoiceSubscription,
  lockMaintenance,
  readMaintenance,
  type MaintenanceReference,
  maintenanceProjection,
  retrieveMaintenance,
  writeMaintenance,
} from './maintenance'
import { productTrialEnding } from './product-trial'
import { stripeClient } from './stripe'

function stripeMaintenanceReference(
  metadata?: Stripe.Metadata | null,
): MaintenanceReference | null {
  const id =
    metadata?.productSubscription ?? metadata?.maintenanceEnrollment ?? metadata?.maintenanceOrder
  if (!id || !/^\d{1,10}$/.test(id) || Number(id) < 1 || Number(id) > 2147483647) return null
  const kind = metadata?.productSubscription
    ? 'product'
    : metadata?.maintenanceEnrollment
      ? 'enrollment'
      : 'order'
  return { kind, id: Number(id) }
}

type LegacyInvoice = Stripe.Invoice & {
  subscription?: string | null
  subscription_details?: { metadata?: Stripe.Metadata | null } | null
}

/** These events share the shop's transaction and webhook deduplication. */
export async function applyMaintenanceEvent(req: PayloadRequest, event: Stripe.Event) {
  let ref: MaintenanceReference | null = null
  let subscriptionId: string | undefined
  let checkout: Stripe.Checkout.Session | undefined

  if (event.type.startsWith('checkout.session.')) {
    checkout = event.data.object as Stripe.Checkout.Session
    ref = stripeMaintenanceReference(checkout.metadata)
  } else if (event.type.startsWith('customer.subscription.')) {
    const subscription = event.data.object as Stripe.Subscription
    ref = stripeMaintenanceReference(subscription.metadata)
    subscriptionId = subscription.id
  } else if (
    event.type === 'invoice.paid' ||
    event.type === 'invoice.payment_failed' ||
    event.type === 'invoice.payment_action_required' ||
    event.type === 'invoice.finalized' ||
    event.type === 'invoice.voided' ||
    event.type === 'invoice.marked_uncollectible'
  ) {
    const invoice = event.data.object as LegacyInvoice
    ref = stripeMaintenanceReference(
      invoice.parent?.subscription_details?.metadata ?? invoice.subscription_details?.metadata,
    )
    subscriptionId = invoiceSubscription(invoice) ?? invoice.subscription ?? undefined
    if (!ref && subscriptionId) {
      const stripe = stripeClient()
      if (stripe)
        ref = stripeMaintenanceReference(
          (await retrieveMaintenance(stripe, subscriptionId)).metadata,
        )
    }
  }
  if (!ref) return false
  const stripe = stripeClient()
  if (!stripe) throw new Error('Stripe subscription client is unavailable')
  await lockMaintenance(req, ref.id, ref.kind)
  const target = await readMaintenance(req, ref)
  const stored = target?.billing
  if (!target || !stored?.attempt) return false
  if (checkout) return syncMaintenanceCheckout(stripe, req, target, checkout)
  if (!subscriptionId || (stored.subscriptionId && stored.subscriptionId !== subscriptionId))
    return false
  let subscription: Stripe.Subscription = await retrieveMaintenance(stripe, subscriptionId)
  if (subscription.metadata.maintenanceAttempt !== stored.attempt) return false
  if (ref.kind === 'product' && event.type === 'customer.subscription.trial_will_end')
    subscription = await productTrialEnding(
      stripe,
      req,
      ref.id,
      subscription,
      (event.data.object as Stripe.Subscription).trial_end,
    )
  await writeMaintenance(req, ref, maintenanceProjection(subscription, stored, event))
  return true
}

export async function applyMaintenanceChargeEvent(req: PayloadRequest, event: Stripe.Event) {
  const stripe = stripeClient()
  if (!stripe) return false
  let charge: Stripe.Charge
  if (event.type === 'charge.refunded') {
    charge = event.data.object as Stripe.Charge
  } else {
    const risk = event.data.object as Stripe.Dispute | Stripe.Radar.EarlyFraudWarning
    charge =
      typeof risk.charge === 'string' ? await stripe.charges.retrieve(risk.charge) : risk.charge
  }
  const intent =
    typeof charge.payment_intent === 'string' ? charge.payment_intent : charge.payment_intent?.id
  if (!intent) return false
  const {
    data: [payment],
  } = await stripe.invoicePayments.list({
    payment: { type: 'payment_intent', payment_intent: intent },
    limit: 1,
  })
  if (!payment) return false
  const invoice =
    typeof payment.invoice === 'string'
      ? await stripe.invoices.retrieve(payment.invoice)
      : payment.invoice
  if (invoice.deleted) return false
  const subscriptionId = invoiceSubscription(invoice)
  const ref = stripeMaintenanceReference(invoice.parent?.subscription_details?.metadata)
  if (!subscriptionId || !ref) return false
  await lockMaintenance(req, ref.id, ref.kind)
  const target = await readMaintenance(req, ref)
  const billing = target?.billing
  if (billing?.subscriptionId !== subscriptionId) return false
  req.payload.logger.warn(
    { maintenance: ref, invoiceId: invoice.id, type: event.type },
    'Stripe maintenance payment needs review',
  )
  if (
    invoice.hosted_invoice_url &&
    invoice.hosted_invoice_url === billing.invoiceUrl &&
    event.type !== 'radar.early_fraud_warning.created'
  ) {
    const invoiceStatus =
      event.type === 'charge.dispute.created'
        ? 'disputed'
        : charge.refunded
          ? 'refunded'
          : 'partially_refunded'
    await writeMaintenance(req, ref, { ...billing, invoiceStatus })
  }
  return true
}
