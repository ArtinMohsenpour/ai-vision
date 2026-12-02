import { sql } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'

import { authTransaction } from '@/lib/customer-auth/transaction'
import { vatRateOf } from './config'
import { maintenanceIsOpen, standaloneOffer } from './maintenance'

export async function reserveMaintenance(
  payload: Payload,
  customer: number,
  locale: 'de' | 'en',
  planId: number,
  approvedAmount: number,
) {
  return authTransaction(payload, async (req, db) => {
    await db.execute(sql`SELECT pg_advisory_xact_lock(784523, ${customer}::integer)`)
    const {
      docs: [plan],
    } = await payload.find({
      collection: 'maintenance-plans',
      where: { id: { equals: planId }, availableOnline: { equals: true } },
      locale,
      req,
      limit: 1,
      depth: 0,
    })
    if (!plan) return null
    const settings = await payload.findGlobal({ slug: 'shop-settings', req, depth: 0 })
    const offer = standaloneOffer(plan.monthlyNet, vatRateOf(settings.vatRate))
    if (!offer || offer.total !== approvedAmount) return null

    const { docs } = await payload.find({
      collection: 'maintenance-enrollments',
      where: { customer: { equals: customer }, plan: { equals: planId }, offerStatus: { equals: 'sent' } },
      sort: '-id',
      pagination: false,
      depth: 0,
      req,
    })
    const inUse = docs.find(
      ({ maintenanceBilling }) =>
        maintenanceBilling?.status === 'checkout' || maintenanceIsOpen(maintenanceBilling?.status),
    )
    if (inUse) return inUse.id
    const reserved = docs.find(
      ({ maintenanceBilling, monthlyNet, vatRate }) =>
        !maintenanceBilling?.consentedAt && monthlyNet === offer.net && vatRate === offer.vatRate,
    )
    if (reserved) return reserved.id

    const record = await payload.create({
      collection: 'maintenance-enrollments',
      data: {
        customer,
        plan: plan.id,
        source: 'self',
        offerStatus: 'sent',
        checkoutLocale: locale,
        title: plan.title,
        description: plan.description,
        monthlyNet: offer.net,
        vatRate: offer.vatRate,
      },
      req,
      context: { maintenanceSystem: true },
    })
    return record.id
  })
}
