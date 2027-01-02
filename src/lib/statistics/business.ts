import type { Payload, PayloadRequest, Where } from 'payload'

import { stripeTestMode } from '@/lib/invoices/issue'
import { enrollmentTarget, maintenanceIsOpen, orderTarget, productTarget } from '@/lib/shop/maintenance'
import { countByMonth, lastMonths, paymentsByMonth } from './months'

export type MonthStatistics = {
  /** `YYYY-MM` */
  month: string
  /** Gross cents received, minus refunds. Without maintenance subscriptions (Stripe only). */
  payments: number
  /** Orders with at least one payment, by the day they were placed. */
  orders: number
  quoteRequests: number
  enquiries: number
  /** Customers with a verified email address, by sign-up day. */
  customers: number
}

export type BusinessStatistics = {
  months: MonthStatistics[]
  open: {
    enquiries: number
    quoteRequests: number
    orders: number
    bills: number
    /** Gross cents still due on sent bills. */
    billsAmount: number
    /** Ordered products that are not marked as ready yet. */
    productSetups: number
  }
  maintenance: { subscriptions: number; monthlyNet: number }
  /** Running product subscriptions; `trials` of them are in their free months. */
  products: { subscriptions: number; trials: number; monthlyNet: number }
  /** Until Stripe is live, the numbers include test payments. */
  testMode: boolean
}

/** What the "to do now" numbers count. The page links to lists with the same filters. */
export const OPEN_WORK = {
  enquiries: { status: { equals: 'new' } },
  quoteRequests: { status: { in: ['new', 'in_review'] } },
  orders: { status: { equals: 'new' } },
  bills: { status: { equals: 'sent' }, paymentStatus: { in: ['unpaid', 'deposit_paid'] } },
  productSetups: {
    needsSetup: { equals: true },
    readyAt: { exists: false },
    'maintenanceBilling.status': { in: ['trialing', 'active'] },
  },
} satisfies Record<string, Where>

const DAY = 24 * 60 * 60 * 1000

/** Business numbers from our own database, for the admin only. Read live, never stored. */
export async function loadBusinessStatistics(
  payload: Payload,
  user: PayloadRequest['user'],
  now = new Date(),
): Promise<BusinessStatistics> {
  if (user?.collection !== 'users') throw new Error('Statistics are for the admin only.')

  const months = lastMonths(now, 12)
  // A day early, so the Berlin month start is always covered; the month buckets do the rest.
  const start = new Date(Date.parse(`${months[0]}-01T00:00:00Z`) - DAY).toISOString()
  const recent: Where = { createdAt: { greater_than_equal: start } }
  const paid: Where = {
    updatedAt: { greater_than_equal: start },
    amountPaid: { greater_than: 0 },
  }
  const subscribed: Where = { 'maintenanceBilling.subscriptionId': { exists: true } }
  const options = { user, overrideAccess: false, depth: 0, pagination: false } as const
  const created = { createdAt: true } as const
  const received = { payments: true, manualPayments: true, updatedAt: true } as const

  const [
    customers,
    orders,
    quoteRequests,
    enquiries,
    paidOrders,
    paidBills,
    openEnquiries,
    openQuoteRequests,
    openOrders,
    openBills,
    projectPlans,
    standalonePlans,
    productPlans,
  ] = await Promise.all([
    payload.find({
      collection: 'customers',
      where: { ...recent, _verified: { equals: true } },
      select: created,
      ...options,
    }),
    payload.find({
      collection: 'orders',
      where: { ...recent, amountPaid: { greater_than: 0 } },
      select: created,
      ...options,
    }),
    payload.find({ collection: 'quote-requests', where: recent, select: created, ...options }),
    payload.find({ collection: 'form-submissions', where: recent, select: created, ...options }),
    payload.find({ collection: 'orders', where: paid, select: received, ...options }),
    payload.find({ collection: 'bills', where: paid, select: received, ...options }),
    payload.count({
      collection: 'form-submissions',
      where: OPEN_WORK.enquiries,
      user,
      overrideAccess: false,
    }),
    payload.count({
      collection: 'quote-requests',
      where: OPEN_WORK.quoteRequests,
      user,
      overrideAccess: false,
    }),
    payload.count({ collection: 'orders', where: OPEN_WORK.orders, user, overrideAccess: false }),
    payload.find({
      collection: 'bills',
      where: OPEN_WORK.bills,
      select: { balanceDue: true },
      ...options,
    }),
    payload.find({ collection: 'orders', where: subscribed, ...options }),
    payload.find({ collection: 'maintenance-enrollments', where: subscribed, ...options }),
    payload.find({ collection: 'product-subscriptions', where: subscribed, ...options }),
  ])

  const testMode = stripeTestMode()
  const count = (docs: { createdAt: string }[]) =>
    countByMonth(
      docs.map((doc) => doc.createdAt),
      months,
    )
  const byMonth = {
    payments: paymentsByMonth([...paidOrders.docs, ...paidBills.docs], months, testMode),
    orders: count(orders.docs),
    quoteRequests: count(quoteRequests.docs),
    enquiries: count(enquiries.docs),
    customers: count(customers.docs),
  }
  const plans = [
    ...projectPlans.docs.map(orderTarget),
    ...standalonePlans.docs.map(enrollmentTarget),
  ].filter((plan) => maintenanceIsOpen(plan.billing?.status))
  const runningProducts = productPlans.docs.filter(({ maintenanceBilling }) =>
    maintenanceIsOpen(maintenanceBilling?.status),
  )
  const isTrial = ({ maintenanceBilling }: (typeof runningProducts)[number]) =>
    maintenanceBilling?.status === 'trialing'

  return {
    months: months.map((month, index) => ({
      month,
      payments: byMonth.payments[index],
      orders: byMonth.orders[index],
      quoteRequests: byMonth.quoteRequests[index],
      enquiries: byMonth.enquiries[index],
      customers: byMonth.customers[index],
    })),
    open: {
      enquiries: openEnquiries.totalDocs,
      quoteRequests: openQuoteRequests.totalDocs,
      orders: openOrders.totalDocs,
      bills: openBills.docs.length,
      billsAmount: openBills.docs.reduce((sum, bill) => sum + (bill.balanceDue ?? 0), 0),
      productSetups: runningProducts.filter((record) => record.needsSetup && !record.readyAt).length,
    },
    maintenance: {
      subscriptions: plans.length,
      monthlyNet: plans.reduce((sum, plan) => sum + (plan.offer?.net ?? 0), 0),
    },
    products: {
      subscriptions: runningProducts.length,
      trials: runningProducts.filter(isTrial).length,
      // Free months bring nothing in yet.
      monthlyNet: runningProducts
        .filter((record) => !isTrial(record))
        .reduce((sum, record) => sum + (productTarget(record).offer?.net ?? 0), 0),
    },
    testMode,
  }
}
