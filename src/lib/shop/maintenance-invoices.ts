import type { Payload } from 'payload'

import type { MaintenanceEnrollment, Order, ProductSubscription } from '@/payload-types'
import { stripeClient } from './stripe'

export type MaintenanceInvoice = {
  id: string
  reference: string | null
  title: string
  includesHosting: boolean
  date: number
  status: 'paid' | 'open' | 'void' | 'uncollectible'
  amount: number
  url: string
}

export async function listMaintenanceInvoices(
  payload: Payload,
  customer: number,
  orders: Order[],
  subscriptions: MaintenanceEnrollment[],
  products: ProductSubscription[] = [],
): Promise<MaintenanceInvoice[]> {
  const stripe = stripeClient()
  const records = [...orders, ...subscriptions, ...products]
  if (!stripe || !records.some(({ maintenanceBilling }) => maintenanceBilling?.renewsAt)) return []
  const { stripeCustomerId } = await payload.findByID({
    collection: 'customers',
    id: customer,
    depth: 0,
    select: { stripeCustomerId: true },
    overrideAccess: true,
  })
  if (!stripeCustomerId) return []

  // Only surface invoices for the maintenance records the caller could read as this customer.
  const enrollmentTitles = new Map(subscriptions.map((plan) => [String(plan.id), plan.title]))
  const productTitles = new Map(products.map(({ id, title }) => [String(id), title]))
  const orderTitles = new Map(orders.map((order) => [String(order.id), order.snapshot]))
  const invoices: MaintenanceInvoice[] = []
  try {
    for await (const invoice of stripe.invoices.list({ customer: stripeCustomerId, limit: 100 })) {
      const metadata = invoice.parent?.subscription_details?.metadata
      const snapshot = metadata?.maintenanceOrder
        ? orderTitles.get(metadata.maintenanceOrder)
        : null
      const title = metadata?.productSubscription
        ? productTitles.get(metadata.productSubscription)
        : metadata?.maintenanceEnrollment
          ? enrollmentTitles.get(metadata.maintenanceEnrollment)
          : snapshot?.serviceTitle
      const url = invoice.hosted_invoice_url
      const status = (['paid', 'open', 'void', 'uncollectible'] as const).find(
        (state) => state === invoice.status,
      )
      if (
        !title ||
        !url?.startsWith('https://invoice.stripe.com/') ||
        invoice.currency !== 'eur' ||
        !status ||
        // Stripe writes an invoice over nothing when free months begin.
        (metadata?.productSubscription && invoice.total === 0)
      )
        continue
      invoices.push({
        id: invoice.id,
        reference: invoice.number,
        title,
        includesHosting: Boolean(snapshot?.hostingMonthly || metadata?.productSubscription),
        date: (invoice.status_transitions?.paid_at ?? invoice.created) * 1000,
        status,
        amount: invoice.total,
        url,
      })
    }
  } catch (error) {
    payload.logger.warn({ err: error, customer }, 'Stripe maintenance invoice list is unavailable')
  }
  return invoices
}
