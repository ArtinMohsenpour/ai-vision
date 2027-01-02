import type { Payload, PayloadRequest } from 'payload'
import type Stripe from 'stripe'

import { authTransaction } from '@/lib/customer-auth/transaction'
import { deferAfterCommit } from './defer'
import {
  lockMaintenance,
  maintenanceIsOpen,
  maintenanceProjection,
  retrieveMaintenance,
} from './maintenance'
import { sendSetupWaiting, sendTrialEnding } from './product-email'
import { addMonths } from './trial'

/*
 * The free months of a product subscription. Nobody pays before the product works for them: for a
 * product we set up first, they start again when the owner presses "Ready", and until then they
 * extend themselves (docs/shop.md, "Products").
 */

const system = { overrideAccess: true, context: { maintenanceSystem: true } } as const
const seconds = (date: Date) => Math.floor(date.getTime() / 1000)

const isEnding = (subscription: Stripe.Subscription) =>
  Boolean(subscription.cancel_at || subscription.cancel_at_period_end)

const moveTrialEnd = (stripe: Stripe, subscription: Stripe.Subscription, end: Date) =>
  stripe.subscriptions.update(subscription.id, {
    trial_end: seconds(end),
    proration_behavior: 'none',
    expand: ['latest_invoice'],
  })

/**
 * Stripe says three days ahead that free months end. Not set up yet: one more month, and a note to
 * the owner. Otherwise the customer gets one reminder with the date and the price. `announced` is
 * the end the event speaks of (Unix seconds); if it has moved since, nothing happens.
 */
export async function productTrialEnding(
  stripe: Stripe,
  req: PayloadRequest,
  id: number,
  subscription: Stripe.Subscription,
  announced: number | null,
): Promise<Stripe.Subscription> {
  const end = subscription.trial_end
  if (subscription.status !== 'trialing' || !end || isEnding(subscription)) return subscription
  if (end !== announced) return subscription
  const record = await req.payload.findByID({
    collection: 'product-subscriptions',
    id,
    depth: 0,
    req,
    overrideAccess: true,
  })
  const ends = new Date(end * 1000)
  if (record.needsSetup && !record.readyAt) {
    const extended = await moveTrialEnd(stripe, subscription, addMonths(ends, 1))
    await deferAfterCommit(() => sendSetupWaiting(req.payload, record), req.payload.logger)
    return extended
  }
  if (record.reminderSentFor !== ends.toISOString()) {
    await req.payload.update({
      collection: 'product-subscriptions',
      id,
      data: { reminderSentFor: ends.toISOString() },
      req,
      ...system,
    })
    await deferAfterCommit(() => sendTrialEnding(req.payload, record, ends), req.payload.logger)
  }
  return subscription
}

export type ReadyProblem = 'notOrdered' | 'ended'

/** "Ready" in the admin: the product works for this customer, so the free months start now. */
export async function markProductReady(
  payload: Payload,
  stripe: Stripe,
  id: number,
  now = new Date(),
): Promise<{ ok: true } | { ok: false; problem: ReadyProblem }> {
  return authTransaction(payload, async (req) => {
    await lockMaintenance(req, id, 'product')
    const record = await payload.findByID({
      collection: 'product-subscriptions',
      id,
      depth: 0,
      req,
      overrideAccess: true,
    })
    const billing = record.maintenanceBilling
    if (!billing?.subscriptionId) return { ok: false, problem: 'notOrdered' }
    if (record.readyAt) return { ok: true }
    let subscription = await retrieveMaintenance(stripe, billing.subscriptionId)
    if (!maintenanceIsOpen(subscription.status)) return { ok: false, problem: 'ended' }
    if (subscription.status === 'trialing' && record.trialMonths && !isEnding(subscription)) {
      const end = addMonths(now, record.trialMonths)
      if (seconds(end) > (subscription.trial_end ?? 0))
        subscription = await moveTrialEnd(stripe, subscription, end)
    }
    await payload.update({
      collection: 'product-subscriptions',
      id,
      data: {
        readyAt: now.toISOString(),
        maintenanceBilling: maintenanceProjection(subscription, billing),
      },
      req,
      ...system,
    })
    return { ok: true }
  })
}
