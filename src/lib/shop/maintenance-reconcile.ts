import type { Payload } from 'payload'

import {
  changeOwnedMaintenance,
  retrieveMaintenance,
  maintenanceProjection,
  writeMaintenance,
  type MaintenanceReference,
} from './maintenance'
import { syncMaintenanceCheckout } from './maintenance-checkout'
import { stripeClient } from './stripe'

export function maintenanceNeedsSync(
  billing?: {
    status?: string | null
    invoiceStatus?: string | null
    endsAt?: string | null
    renewsAt?: string | null
  } | null,
) {
  return Boolean(
    billing &&
    billing.status !== 'canceled' &&
    (billing.status === 'checkout' ||
      billing.status === 'incomplete' ||
      billing.status === 'past_due' ||
      billing.invoiceStatus === 'processing' ||
      // The free months are over; the webhook with the first payment may be late.
      (billing.status === 'trialing' &&
        billing.renewsAt &&
        Date.parse(billing.renewsAt) <= Date.now()) ||
      (billing.endsAt && Date.parse(billing.endsAt) <= Date.now())),
  )
}

/** Recovers a completed subscription Checkout when the delivery of its webhook was delayed. */
export async function reconcileMaintenance(
  payload: Payload,
  ref: MaintenanceReference,
  customer: number,
) {
  const stripe = stripeClient()
  if (!stripe) return false
  try {
    return await changeOwnedMaintenance(payload, ref, customer, async (req, target) => {
      if (target.billing?.status === 'checkout' && target.billing.sessionId) {
        const session = await stripe.checkout.sessions.retrieve(
          target.billing.sessionId,
          {},
          { timeout: 5000, maxNetworkRetries: 0 },
        )
        return syncMaintenanceCheckout(stripe, req, target, session)
      }
      if (!target.billing?.subscriptionId || !maintenanceNeedsSync(target.billing)) return false
      const subscription = await retrieveMaintenance(stripe, target.billing.subscriptionId)
      const projected = maintenanceProjection(subscription, target.billing)
      const fields = ['status', 'invoiceStatus', 'endsAt', 'renewsAt', 'invoiceUrl'] as const
      if (fields.every((field) => projected[field] === target.billing?.[field])) return false
      await writeMaintenance(req, ref, projected)
      return true
    })
  } catch (error) {
    payload.logger.warn({ err: error, ref }, 'Stripe maintenance reconciliation could not finish')
    return false
  }
}
