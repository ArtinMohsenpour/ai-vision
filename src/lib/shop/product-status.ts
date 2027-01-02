import type { ProductSubscription } from '@/payload-types'

export type ProductStatus =
  | 'checkout'
  | 'expired'
  | 'setup'
  | 'trialing'
  | 'active'
  | 'ending'
  | 'canceled'
  | 'problem'

/** One word for where a subscription stands, from Stripe's state and our own "Ready". */
export function productStatus(record: ProductSubscription): ProductStatus {
  const billing = record.maintenanceBilling
  const status = billing?.status
  if (!status || status === 'expired' || status === 'incomplete_expired') return 'expired'
  if (status === 'checkout' || status === 'canceled') return status
  if (billing.endsAt) return 'ending'
  if (['past_due', 'unpaid', 'incomplete', 'paused'].includes(status)) return 'problem'
  if (record.needsSetup && !record.readyAt) return 'setup'
  return status === 'trialing' ? 'trialing' : 'active'
}
