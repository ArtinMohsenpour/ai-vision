// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { loadBusinessStatistics, type BusinessStatistics } from '@/lib/statistics/business'
import { countByMonth, lastMonths, paymentsByMonth } from '@/lib/statistics/months'
import config from '@/payload.config'
import type { Customer, User } from '@/payload-types'

describe('months', () => {
  it('lists the last months in Berlin time, oldest first', () => {
    // 23:30 UTC on 31 December is already January in Berlin.
    expect(lastMonths(new Date('2026-12-31T23:30:00Z'), 3)).toEqual([
      '2026-11',
      '2026-12',
      '2027-01',
    ])
    expect(lastMonths(new Date('2026-03-31T12:00:00Z'), 3)).toEqual([
      '2026-01',
      '2026-02',
      '2026-03',
    ])
  })

  it('counts dates by Berlin month and ignores dates outside the range', () => {
    const counts = countByMonth(
      [
        '2026-10-31T23:30:00Z',
        '2026-11-30T22:59:00Z',
        '2026-11-30T23:00:00Z',
        '2020-01-01T00:00:00Z',
      ],
      ['2026-10', '2026-11', '2026-12'],
    )
    expect(counts).toEqual([0, 2, 1])
  })
})

describe('payments by month', () => {
  const months = ['2026-11', '2026-12']
  const doc = {
    updatedAt: '2026-12-20T12:00:00Z',
    payments: [
      {
        status: 'paid',
        amount: 10000,
        refunded: 2500,
        paidAt: '2026-11-10T12:00:00Z',
        checkoutSessionId: 'cs_live_a',
      },
      { status: 'open', amount: 99900, refunded: 0, paidAt: null, checkoutSessionId: 'cs_live_b' },
      { status: 'paid', amount: 5000, refunded: 0, paidAt: null, checkoutSessionId: 'cs_test_c' },
    ],
    manualPayments: [
      { amount: 3000, date: '2026-12-02T12:00:00Z', testMode: false },
      { amount: 700, date: '2026-12-02T12:00:00Z', testMode: true },
    ],
  }

  it('adds paid Stripe payments, minus refunds, and payments recorded by hand', () => {
    // The payment without a date falls back to the last change of the record, as invoices do.
    expect(paymentsByMonth([doc], months, true)).toEqual([7500, 8700])
  })

  it('leaves out test payments once the shop is live', () => {
    expect(paymentsByMonth([doc], months, false)).toEqual([7500, 3000])
  })
})

describe('business statistics', () => {
  const stamp = randomUUID().slice(0, 8)
  const system = { overrideAccess: true, context: { shopSystem: true } } as const
  const orders: number[] = []
  const bills: number[] = []
  const quotes: number[] = []
  const customers: number[] = []
  let payload: Payload
  let admin: User
  let customer: Customer
  let before: BusinessStatistics
  let after: BusinessStatistics

  const now = new Date()
  const customerData = (label: string, verified: boolean) => ({
    email: `statistics-${label}-${stamp}@example.test`,
    password: `Statistics password ${stamp}!`,
    firstName: 'Test',
    lastName: `Customer ${label}`,
    businessConfirmedAt: now.toISOString(),
    _verified: verified,
  })
  const order = async (amount: number | null) => {
    const { id } = await payload.create({
      collection: 'orders',
      data: {
        customer: customer.id,
        locale: 'de',
        status: 'awaiting_payment',
        snapshot: { total: 10000 },
        ...(amount
          ? {
              payments: [
                {
                  kind: 'full' as const,
                  status: 'paid' as const,
                  amount,
                  refunded: 0,
                  checkoutSessionId: `cs_test_${randomUUID()}`,
                  paidAt: now.toISOString(),
                },
              ],
            }
          : {}),
      },
      ...system,
    })
    orders.push(id)
  }

  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    admin = await payload.create({
      collection: 'users',
      data: {
        email: `statistics-admin-${stamp}@example.test`,
        password: `Statistics admin ${stamp}!`,
        firstName: 'Test',
        lastName: 'Admin',
      },
    })
    const user = { ...admin, collection: 'users' as const }
    before = await loadBusinessStatistics(payload, user, now)

    customer = await payload.create({
      collection: 'customers',
      data: customerData('a', true),
      disableVerificationEmail: true,
    })
    customers.push(customer.id)
    const unverified = await payload.create({
      collection: 'customers',
      data: customerData('b', false),
      disableVerificationEmail: true,
    })
    customers.push(unverified.id)
    await order(10000)
    await order(null) // An abandoned checkout is not an order.
    const quote = await payload.create({
      collection: 'quote-requests',
      data: {
        customer: customer.id,
        description: 'A test request for the statistics page.',
        status: 'new',
        projectStatus: 'quote_only',
      },
      ...system,
    })
    quotes.push(quote.id)
    for (const status of ['draft', 'sent'] as const) {
      const bill = await payload.create({
        collection: 'bills',
        data: {
          customer: customer.id,
          title: `Statistics ${status}`,
          status,
          vatMode: 'zero',
          lines: [{ title: 'Work', pricing: 'fixed', amount: 4200 }],
        },
        ...system,
      })
      bills.push(bill.id)
    }
    after = await loadBusinessStatistics(payload, user, now)
  })

  afterAll(async () => {
    const remove = async (
      collection: 'bills' | 'quote-requests' | 'orders' | 'customers',
      ids: number[],
    ) => {
      if (ids.length) await payload.delete({ collection, where: { id: { in: ids } }, ...system })
    }
    if (orders.length)
      await payload.delete({ collection: 'invoices', where: { order: { in: orders } }, ...system })
    await remove('bills', bills)
    await remove('quote-requests', quotes)
    await remove('orders', orders)
    await remove('customers', customers)
    if (admin) await payload.delete({ collection: 'users', id: admin.id })
  })

  it('returns twelve months ending with the current one', () => {
    expect(after.months).toHaveLength(12)
    expect(after.months.at(-1)?.month).toBe(lastMonths(now, 1)[0])
  })

  it('counts verified customers, paid orders, requests and payments', () => {
    const [was, is] = [before.months.at(-1)!, after.months.at(-1)!]
    expect(is.customers - was.customers).toBe(1)
    expect(is.orders - was.orders).toBe(1)
    expect(is.quoteRequests - was.quoteRequests).toBe(1)
    expect(is.enquiries - was.enquiries).toBe(0)
    expect(is.payments - was.payments).toBe(10000)
  })

  it('lists open work: requests to answer, orders to start and sent, unpaid bills', () => {
    expect(after.open.quoteRequests - before.open.quoteRequests).toBe(1)
    expect(after.open.orders - before.open.orders).toBe(1)
    expect(after.open.bills - before.open.bills).toBe(1)
    expect(after.open.billsAmount - before.open.billsAmount).toBe(4200)
  })

  it('refuses customers and visitors', async () => {
    await expect(
      loadBusinessStatistics(payload, { ...customer, collection: 'customers' as const }, now),
    ).rejects.toThrow('admin')
    await expect(loadBusinessStatistics(payload, null, now)).rejects.toThrow('admin')
  })
})
