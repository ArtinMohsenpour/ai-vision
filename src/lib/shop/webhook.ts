import { NotFound, type Payload, type PayloadRequest } from 'payload'
import type Stripe from 'stripe'

import { authTransaction } from '@/lib/customer-auth/transaction'
import type { Order } from '@/payload-types'
import { startAuthorizedProjectMaintenance } from './automatic-project-maintenance'
import { sendBillPaymentEmails } from './bill-email'
import { applyBillRefund, applyBillSessionEvent } from './bill-webhook'
import { deferAfterCommit } from './defer'
import { sendPaymentEmails } from './email'
import { applyMaintenanceChargeEvent, applyMaintenanceEvent } from './maintenance-webhook'
import { lockMaintenance, maintenanceCanStart } from './maintenance'
import { billingFrom, laterRefund, settlePayment } from './settle-payment'

type Outcome = 'processed' | 'duplicate' | 'ignored'
type Applied = {
  outcome: 'processed' | 'ignored'
  confirmedOrder: number | null
  confirmedBill: number | null
}

const system = { overrideAccess: true, context: { shopSystem: true } } as const
const ignored: Applied = { outcome: 'ignored', confirmedOrder: null, confirmedBill: null }
const processed: Applied = { outcome: 'processed', confirmedOrder: null, confirmedBill: null }

async function orderForSession(req: PayloadRequest, session: Stripe.Checkout.Session) {
  const id = Number(session.metadata?.orderId)
  if (!Number.isSafeInteger(id) || id < 1) return null
  await lockMaintenance(req, id)
  // Only a missing order counts as "unknown"; database errors must reach the route's 500.
  const order = await req.payload
    .findByID({ collection: 'orders', id, depth: 0, req, overrideAccess: true })
    .catch((error: unknown) => {
      if (error instanceof NotFound) return null
      throw error
    })
  // The session must be one this order opened; metadata alone never selects an order.
  return order?.payments?.some((payment) => payment.checkoutSessionId === session.id) ? order : null
}

async function applySessionEvent(req: PayloadRequest, event: Stripe.Event): Promise<Applied> {
  const session = event.data.object as Stripe.Checkout.Session
  const order = await orderForSession(req, session)
  if (!order) return ignored

  const now = new Date().toISOString()
  const results = (order.payments ?? []).map((payment) => {
    const result = settlePayment(payment, event, session, now)
    if (result.confirmed && result.payment.amount !== payment.amount)
      req.payload.logger.warn(`Stripe charged a different amount for order ${order.id}`)
    return result
  })
  const confirmed = results.some((result) => result.confirmed)
  const payments = results.map((result) => result.payment)
  const stillLive = payments.some((payment) => ['paid', 'pending', 'open'].includes(payment.status))
  const manual = (order.manualPayments ?? []).reduce((sum, entry) => sum + (entry.amount ?? 0), 0)
  const data: Partial<Order> = { payments }
  if (confirmed) data.billing = billingFrom(session)
  if (!stillLive && manual === 0 && order.status === 'awaiting_payment') data.status = 'cancelled'

  await req.payload.update({ collection: 'orders', id: order.id, data, req, ...system })
  return { outcome: 'processed', confirmedOrder: confirmed ? order.id : null, confirmedBill: null }
}

/**
 * True when the refunded charge belongs to an order or bill whose payment is not recorded yet:
 * Stripe does not promise any order of events. Checkout puts the metadata on the payment intent
 * and Stripe copies it to the charge.
 */
async function refundIsEarly(req: PayloadRequest, charge: Stripe.Charge) {
  const collection = charge.metadata?.billId ? 'bills' : 'orders'
  const id = Number(charge.metadata?.billId ?? charge.metadata?.orderId)
  if (!Number.isSafeInteger(id) || id < 1) return false
  const record = await req.payload.findByID({
    collection,
    id,
    depth: 0,
    req,
    overrideAccess: true,
    disableErrors: true,
  })
  return Boolean(
    (record?.payments as { status: string; checkoutSessionId?: string | null }[] | undefined)?.some(
      ({ status, checkoutSessionId }) => checkoutSessionId && status !== 'paid',
    ),
  )
}

/** Stores Stripe's refunded total on the payment of that payment intent: orders first, then bills. */
async function applyRefund(req: PayloadRequest, event: Stripe.Event): Promise<Applied> {
  const charge = event.data.object as Stripe.Charge
  const intent =
    typeof charge.payment_intent === 'string' ? charge.payment_intent : charge.payment_intent?.id
  if (!intent) return ignored
  const { docs } = await req.payload.find({
    collection: 'orders',
    where: { 'payments.paymentIntentId': { equals: intent } },
    depth: 0,
    limit: 1,
    req,
    overrideAccess: true,
  })
  if (!docs[0]) {
    if (await applyBillRefund(req, intent, charge.amount_refunded)) return processed
    if (await refundIsEarly(req, charge))
      throw new Error('The refund arrived before its payment; Stripe sends it again')
    return ignored
  }
  // Read again under the lock that checkout and the payment events take, too.
  await lockMaintenance(req, docs[0].id)
  const order = await req.payload.findByID({
    collection: 'orders',
    id: docs[0].id,
    depth: 0,
    req,
    overrideAccess: true,
  })
  const payments = (order.payments ?? []).map((payment) =>
    payment.paymentIntentId === intent
      ? { ...payment, refunded: laterRefund(payment.refunded, charge.amount_refunded) }
      : payment,
  )
  await req.payload.update({
    collection: 'orders',
    id: order.id,
    data: { payments },
    req,
    ...system,
  })
  return processed
}

/** A Checkout Session opened for a bill carries `billId`; every other session belongs to an order. */
const isBillSession = (event: Stripe.Event) =>
  Boolean((event.data.object as Stripe.Checkout.Session).metadata?.billId)

/**
 * Applies one verified Stripe event exactly once: the event row and the order or bill change
 * commit together, and a repeated event ID is reported as a duplicate. Emails go out after the
 * commit.
 */
export async function handleStripeEvent(payload: Payload, event: Stripe.Event): Promise<Outcome> {
  let result: Applied
  try {
    result = await authTransaction(payload, async (req) => {
      await payload.create({
        collection: 'stripe-events',
        data: { eventId: event.id, type: event.type, processedAt: new Date().toISOString() },
        req,
        overrideAccess: true,
      })
      if (await applyMaintenanceEvent(req, event)) return processed
      if (event.type.startsWith('checkout.session.'))
        return isBillSession(event)
          ? { ...(await applyBillSessionEvent(req, event)), confirmedOrder: null }
          : applySessionEvent(req, event)
      if (event.type === 'charge.refunded') {
        const refund = await applyRefund(req, event)
        if (refund.outcome === 'processed') return refund
      }
      if (event.type === 'charge.refunded' || event.type === 'charge.dispute.created' ||
          event.type === 'radar.early_fraud_warning.created') {
        return (await applyMaintenanceChargeEvent(req, event)) ? processed : ignored
      }
      return ignored
    })
  } catch (error) {
    // A concurrent delivery of the same event commits first; this one then finds its row.
    const { totalDocs } = await payload.count({
      collection: 'stripe-events',
      where: { eventId: { equals: event.id } },
      overrideAccess: true,
    })
    if (totalDocs > 0) return 'duplicate'
    throw error
  }

  if (result.outcome === 'ignored')
    payload.logger.warn(
      { eventId: event.id, type: event.type },
      'Stripe event did not match an order or a bill',
    )
  if (result.confirmedOrder) {
    const order = await payload.findByID({
      collection: 'orders',
      id: result.confirmedOrder,
      depth: 1,
      overrideAccess: true,
    })
    await deferAfterCommit(() => sendPaymentEmails(payload, order), payload.logger)
    if (order.maintenanceBilling?.status === 'authorized' && maintenanceCanStart(order)) {
      await deferAfterCommit(async () => {
        await startAuthorizedProjectMaintenance(payload, order.id)
      }, payload.logger)
    }
  }
  if (result.confirmedBill) {
    const bill = await payload.findByID({
      collection: 'bills',
      id: result.confirmedBill,
      depth: 0,
      overrideAccess: true,
    })
    await deferAfterCommit(() => sendBillPaymentEmails(payload, bill), payload.logger)
  }
  return result.outcome
}
