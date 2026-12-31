import { NotFound, type PayloadRequest } from 'payload'
import type Stripe from 'stripe'

import type { Bill } from '@/payload-types'
import { lockBill } from './bill-lock'
import { billingFrom, laterRefund, settlePayment } from './settle-payment'

const system = { overrideAccess: true, context: { shopSystem: true } } as const

async function billForSession(req: PayloadRequest, session: Stripe.Checkout.Session) {
  const id = Number(session.metadata?.billId)
  if (!Number.isSafeInteger(id) || id < 1) return null
  await lockBill(req, id)
  // Only a missing bill counts as "unknown"; database errors must reach the route's 500.
  const bill = await req.payload
    .findByID({ collection: 'bills', id, depth: 0, req, overrideAccess: true })
    .catch((error: unknown) => {
      if (error instanceof NotFound) return null
      throw error
    })
  // The session must be one this bill opened; metadata alone never selects a bill.
  return bill?.payments?.some((payment) => payment.checkoutSessionId === session.id) ? bill : null
}

/** Money for a cancelled or already paid bill is real: it is recorded, and the owner refunds it. */
function warnIfNotDue(req: PayloadRequest, bill: Bill) {
  const number = bill.number ?? `#${bill.id}`
  if (bill.status === 'cancelled')
    req.payload.logger.warn(
      `Bill ${number} is cancelled but received a Stripe payment; refund it in Stripe`,
    )
  else if ((bill.balanceDue ?? 0) <= 0)
    req.payload.logger.warn(
      `Bill ${number} was already paid but received another Stripe payment; refund it in Stripe`,
    )
}

/**
 * Applies a Checkout Session event to the bill whose payments hold that session. A bill stays
 * `sent` whatever happens to a session; its payment status follows from the payments.
 */
export async function applyBillSessionEvent(
  req: PayloadRequest,
  event: Stripe.Event,
): Promise<{ outcome: 'processed' | 'ignored'; confirmedBill: number | null }> {
  const session = event.data.object as Stripe.Checkout.Session
  const bill = await billForSession(req, session)
  if (!bill) return { outcome: 'ignored', confirmedBill: null }

  const now = new Date().toISOString()
  const results = (bill.payments ?? []).map((payment) => {
    const result = settlePayment(payment, event, session, now)
    if (result.confirmed && result.payment.amount !== payment.amount)
      req.payload.logger.warn(`Stripe charged a different amount for bill ${bill.id}`)
    return result
  })
  const confirmed = results.some((result) => result.confirmed)
  const data: Partial<Bill> = { payments: results.map((result) => result.payment) }
  if (confirmed) {
    data.billing = billingFrom(session)
    warnIfNotDue(req, bill)
  }

  await req.payload.update({ collection: 'bills', id: bill.id, data, req, ...system })
  return { outcome: 'processed', confirmedBill: confirmed ? bill.id : null }
}

/** Stores Stripe's refunded total on the bill payment of `intent`; false when no bill has it. */
export async function applyBillRefund(
  req: PayloadRequest,
  intent: string,
  refunded: number,
): Promise<boolean> {
  const { docs } = await req.payload.find({
    collection: 'bills',
    where: { 'payments.paymentIntentId': { equals: intent } },
    select: { number: true },
    depth: 0,
    limit: 1,
    req,
    overrideAccess: true,
  })
  if (!docs[0]) return false
  await lockBill(req, docs[0].id)
  const bill = await req.payload.findByID({
    collection: 'bills',
    id: docs[0].id,
    depth: 0,
    req,
    overrideAccess: true,
  })
  const payments = (bill.payments ?? []).map((payment) =>
    payment.paymentIntentId === intent
      ? { ...payment, refunded: laterRefund(payment.refunded, refunded) }
      : payment,
  )
  await req.payload.update({
    collection: 'bills',
    id: bill.id,
    data: { payments },
    req,
    ...system,
  })
  return true
}
