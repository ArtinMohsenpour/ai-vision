// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { authTransaction } from '@/lib/customer-auth/transaction'
import { invoiceStatus, invoiceStatusText, issueMissingInvoices } from '@/lib/invoices/issue'
import config from '@/payload.config'
import type { Bill, Customer, Invoice, Order, ShopSetting, User } from '@/payload-types'

let payload: Payload
let admin: User
let withAddress: Customer
let withoutAddress: Customer
let previousSettings: ShopSetting
const stamp = randomUUID().slice(0, 8)
const system = { overrideAccess: true, context: { shopSystem: true } } as const
const asAdmin = () => ({ user: { ...admin, collection: 'users' as const }, overrideAccess: false })
const orders: number[] = []
const bills: number[] = []
let sessions = 0

const seller = {
  legalName: 'Rheino Test',
  street: 'Rheinufer 1',
  postalCode: '50667',
  city: 'Köln',
  country: 'Deutschland',
  email: 'hallo@rheino.example',
  taxNumber: '214/5000/1234',
  iban: 'DE02120300000000202051',
  smallBusiness: true,
  numberPrefix: 'RE',
}

const customerData = (label: string, address: boolean) => ({
  email: `invoice-issue-${label}-${stamp}@example.test`,
  password: `Invoice issue password ${stamp}!`,
  firstName: 'Erika',
  lastName: `Muster ${label}`,
  businessConfirmedAt: new Date().toISOString(),
  _verified: true,
  ...(address
    ? {
        company: 'Café Muster',
        address: { street: 'Domstraße 2', postalCode: '50668', city: 'Köln' },
      }
    : {}),
})

const billing = {
  name: 'Erika Muster',
  line1: 'Hohe Straße 5',
  postalCode: '50667',
  city: 'Köln',
  country: 'DE',
}

type Payment = NonNullable<Order['payments']>[number]
const openPayment = (amount: number, kind: Payment['kind'] = 'full'): Payment => ({
  kind,
  status: 'open',
  amount,
  refunded: 0,
  checkoutSessionId: `cs_test_invoice_${stamp}_${++sessions}`,
  expiresAt: new Date(Date.now() + 3600_000).toISOString(),
})

async function createOrder(
  total: number,
  payments: Payment[],
  deposit?: { percent: number; net: number },
) {
  const order = await payload.create({
    collection: 'orders',
    data: {
      customer: withAddress.id,
      locale: 'de',
      status: 'awaiting_payment',
      snapshot: {
        serviceTitle: 'Websites',
        baseName: 'Starter website',
        basePrice: total,
        subtotal: total,
        vatRate: 0,
        vat: 0,
        total,
        deliveryDays: 5,
        ...(deposit ? { depositPercent: deposit.percent, depositNet: deposit.net } : {}),
      },
      payments,
    },
    ...system,
  })
  orders.push(order.id)
  return order
}

/** Stripe confirms the payment at `index` (as the webhook does). */
async function pay(order: Order, index: number) {
  const stored = await payload.findByID({ collection: 'orders', id: order.id, depth: 0 })
  return payload.update({
    collection: 'orders',
    id: order.id,
    data: {
      billing,
      payments: stored.payments!.map((payment, at) =>
        at === index
          ? { ...payment, status: 'paid' as const, paidAt: new Date().toISOString() }
          : payment,
      ),
    },
    ...system,
  })
}

const invoicesOf = async (where: { order: number } | { bill: number }) =>
  (
    await payload.find({
      collection: 'invoices',
      where:
        'order' in where ? { order: { equals: where.order } } : { bill: { equals: where.bill } },
      sort: 'issuedAt',
      depth: 0,
      pagination: false,
    })
  ).docs as Invoice[]

async function sentBill(customer: Customer, data: Partial<Bill> = {}) {
  const bill = await payload.create({
    collection: 'bills',
    data: {
      customer: customer.id,
      status: 'draft',
      vatMode: 'shop',
      title: 'App development',
      lines: [{ title: 'Development', pricing: 'fixed', amount: 20000 }],
      ...data,
    } as Bill,
    depth: 0,
    ...asAdmin(),
  })
  bills.push(bill.id)
  return payload.update({
    collection: 'bills',
    id: bill.id,
    data: { status: 'sent' },
    depth: 0,
    ...asAdmin(),
  })
}

const transfer = (amount: number, issueInvoice: boolean) => ({
  amount,
  method: 'bank_transfer' as const,
  date: new Date().toISOString(),
  issueInvoice,
})

async function refusal(write: Promise<unknown>): Promise<string> {
  const error = await write.then(
    () => {
      throw new Error('Expected the write to be refused')
    },
    (reason: unknown) => reason,
  )
  const { message, data } = error as { message: string; data?: { errors?: { message: string }[] } }
  return [message, ...(data?.errors ?? []).map((entry) => entry.message)].join('\n')
}

const settings = (data: Partial<ShopSetting>) =>
  payload.updateGlobal({ slug: 'shop-settings', data })

describe('issuing invoices', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    previousSettings = await payload.findGlobal({ slug: 'shop-settings' })
    withAddress = await payload.create({ collection: 'customers', data: customerData('a', true) })
    withoutAddress = await payload.create({
      collection: 'customers',
      data: customerData('b', false),
    })
    admin = await payload.create({
      collection: 'users',
      data: {
        email: `invoice-issue-admin-${stamp}@example.test`,
        password: `Invoice issue admin ${stamp}!`,
        firstName: 'Shop',
        lastName: 'Admin',
      },
    })
  })

  beforeEach(async () => {
    await settings({ vatRate: '0', invoice: seller })
  })

  afterAll(async () => {
    // Test invoices go with their order or bill.
    if (orders.length) await payload.delete({ collection: 'orders', where: { id: { in: orders } } })
    if (bills.length)
      await payload.delete({ collection: 'bills', where: { id: { in: bills } }, ...system })
    await payload.delete({
      collection: 'customers',
      where: { id: { in: [withAddress.id, withoutAddress.id] } },
    })
    await payload.delete({ collection: 'users', id: admin.id })
    // As the system: only it may reset "Invoicing started".
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: { vatRate: previousSettings.vatRate, invoice: previousSettings.invoice ?? {} },
      context: { shopSystem: true },
    })
  })

  it('issues an invoice when a Stripe payment is confirmed', async () => {
    const order = await createOrder(50000, [openPayment(50000)])
    await pay(order, 0)
    const [invoice, ...more] = await invoicesOf({ order: order.id })
    expect(more).toHaveLength(0)
    expect(invoice).toMatchObject({
      kind: 'invoice',
      amount: 50000,
      testMode: true,
      paymentMethod: 'stripe',
      customer: withAddress.id,
    })
    expect(invoice.number).toMatch(/^TEST-RE-\d{4}-\d{4,}$/)
    expect(invoice.data).toMatchObject({
      taxNote: 'smallBusiness',
      due: { net: 50000, vat: 0, gross: 50000 },
      buyer: { address: ['Hohe Straße 5', '50667 Köln'] },
    })
  })

  it('issues one invoice when the same payment is saved twice', async () => {
    const order = await createOrder(30000, [openPayment(30000)])
    await pay(order, 0)
    await pay(order, 0)
    expect(await invoicesOf({ order: order.id })).toHaveLength(1)
  })

  it('issues a deposit invoice and a final invoice', async () => {
    const order = await createOrder(100000, [openPayment(30000, 'deposit')], {
      percent: 30,
      net: 30000,
    })
    await pay(order, 0)
    const stored = await payload.findByID({ collection: 'orders', id: order.id, depth: 0 })
    await payload.update({
      collection: 'orders',
      id: order.id,
      data: { payments: [...stored.payments!, openPayment(70000, 'balance')] },
      ...system,
    })
    await pay(order, 1)
    const [deposit, final] = await invoicesOf({ order: order.id })
    expect(deposit).toMatchObject({ kind: 'deposit', amount: 30000 })
    expect(final).toMatchObject({ kind: 'final', amount: 70000 })
    const data = final.data as { deductions: { number: string }[]; due: { gross: number } }
    expect(data.deductions[0].number).toBe(deposit.number)
    expect(data.due.gross).toBe(70000)
  })

  it('invoices a bank transfer only when "Issue invoice" is ticked', async () => {
    const bill = await sentBill(withAddress)
    const unticked = await payload.update({
      collection: 'bills',
      id: bill.id,
      data: { manualPayments: [transfer(20000, false)] },
      depth: 0,
      ...asAdmin(),
    })
    expect(await invoicesOf({ bill: bill.id })).toHaveLength(0)
    await payload.update({
      collection: 'bills',
      id: bill.id,
      data: {
        manualPayments: unticked.manualPayments!.map((row) => ({ ...row, issueInvoice: true })),
      },
      depth: 0,
      ...asAdmin(),
    })
    const [invoice] = await invoicesOf({ bill: bill.id })
    expect(invoice).toMatchObject({
      kind: 'invoice',
      amount: 20000,
      paymentMethod: 'bank_transfer',
    })
    const stored = await payload.findByID({ collection: 'bills', id: bill.id, depth: 0 })
    expect(stored.manualPayments?.[0].invoice).toBe(invoice.id)
    // The profile's address is used without Stripe billing details.
    expect(invoice.data).toMatchObject({
      buyer: { company: 'Café Muster', address: ['Domstraße 2', '50668 Köln'] },
    })
  })

  it('keeps invoiced bank transfers as they are', async () => {
    const bill = await sentBill(withAddress)
    const ticked = await payload.update({
      collection: 'bills',
      id: bill.id,
      data: { manualPayments: [transfer(20000, true)] },
      depth: 0,
      ...asAdmin(),
    })
    const row = ticked.manualPayments![0]
    const edited = await payload.update({
      collection: 'bills',
      id: bill.id,
      data: { manualPayments: [{ ...row, amount: 1, issueInvoice: false }] },
      depth: 0,
      ...asAdmin(),
    })
    expect(edited.manualPayments?.[0]).toMatchObject({ amount: 20000, issueInvoice: true })
    const removed = await payload.update({
      collection: 'bills',
      id: bill.id,
      data: { manualPayments: [] },
      depth: 0,
      ...asAdmin(),
    })
    expect(removed.manualPayments).toHaveLength(1)

    // Orders: restoring an older version keeps the invoiced row too.
    const order = await createOrder(40000, [])
    await payload.update({
      collection: 'orders',
      id: order.id,
      data: { manualPayments: [transfer(40000, true)] },
      depth: 0,
      ...asAdmin(),
    })
    expect(await invoicesOf({ order: order.id })).toHaveLength(1)
    const { docs: versions } = await payload.findVersions({
      collection: 'orders',
      where: { parent: { equals: order.id } },
      sort: 'createdAt',
      limit: 1,
    })
    await payload.restoreVersion({ collection: 'orders', id: versions[0].id, ...asAdmin() })
    const restored = await payload.findByID({ collection: 'orders', id: order.id, depth: 0 })
    expect(restored.manualPayments).toHaveLength(1)
    expect(restored.manualPayments?.[0]).toMatchObject({ amount: 40000, issueInvoice: true })
  })

  it('refuses to issue for a customer without an address', async () => {
    const bill = await sentBill(withoutAddress)
    expect(
      await refusal(
        payload.update({
          collection: 'bills',
          id: bill.id,
          data: { manualPayments: [transfer(20000, true)] },
          ...asAdmin(),
        }),
      ),
    ).toMatch(/billing address before issuing an invoice/)
  })

  it('issues nothing for a cancelled bill or an overpayment, and reports why', async () => {
    const bill = await sentBill(withAddress)
    await payload.update({
      collection: 'bills',
      id: bill.id,
      data: { status: 'cancelled' },
      ...asAdmin(),
    })
    // A Stripe payment that was already under way still arrives.
    await payload.update({
      collection: 'bills',
      id: bill.id,
      data: {
        billing,
        payments: [{ ...openPayment(20000), status: 'paid', paidAt: new Date().toISOString() }],
      },
      ...system,
    })
    expect(await invoicesOf({ bill: bill.id })).toHaveLength(0)
    const cancelled = await payload.findByID({ collection: 'bills', id: bill.id, depth: 0 })
    expect(await invoiceStatus(payload, { type: 'bill', doc: cancelled })).toMatchObject([
      { amount: 20000, invoice: null, problem: 'refund' },
    ])

    const order = await createOrder(25000, [openPayment(25000), openPayment(25000)])
    await pay(order, 0)
    const paidTwice = await pay(order, 1)
    expect(await invoicesOf({ order: order.id })).toHaveLength(1)
    const status = await invoiceStatus(payload, { type: 'order', doc: paidTwice })
    expect(status.map((entry) => entry.problem)).toEqual([null, 'refund'])
    expect(status[0].invoice?.number).toMatch(/^TEST-RE-/)
  })

  it('issues nothing while seller details are missing or the tax status does not match', async () => {
    await settings({ invoice: { ...seller, iban: null } })
    const missing = await pay(await createOrder(10000, [openPayment(10000)]), 0)
    expect(await invoicesOf({ order: missing.id })).toHaveLength(0)
    expect((await invoiceStatus(payload, { type: 'order', doc: missing }))[0].problem).toBe(
      'sellerMissing',
    )
    await settings({ invoice: { ...seller, smallBusiness: false } })
    const mismatch = await pay(await createOrder(10000, [openPayment(10000)]), 0)
    expect(await invoicesOf({ order: mismatch.id })).toHaveLength(0)
    expect((await invoiceStatus(payload, { type: 'order', doc: mismatch }))[0].problem).toBe(
      'taxMismatch',
    )
  })

  it('refuses to delete an order with real invoices, and removes test invoices with it', async () => {
    class Rollback extends Error {}
    // A live payment takes a real number: done in a transaction that is rolled back.
    await authTransaction(payload, async (req) => {
      const order = await payload.create({
        collection: 'orders',
        data: {
          customer: withAddress.id,
          locale: 'de',
          status: 'awaiting_payment',
          snapshot: { total: 10000, vat: 0, vatRate: 0 },
          payments: [{ ...openPayment(10000), checkoutSessionId: `cs_live_${stamp}` }],
        },
        req,
        ...system,
      })
      await payload.update({
        collection: 'orders',
        id: order.id,
        data: {
          billing,
          payments: order.payments!.map((payment) => ({
            ...payment,
            status: 'paid' as const,
            paidAt: new Date().toISOString(),
          })),
        },
        req,
        ...system,
      })
      expect(await refusal(payload.delete({ collection: 'orders', id: order.id, req }))).toMatch(
        /has invoices/,
      )
      throw new Rollback()
    }).catch((error: unknown) => {
      if (!(error instanceof Rollback)) throw error
    })

    const order = await pay(await createOrder(10000, [openPayment(10000)]), 0)
    expect(await invoicesOf({ order: order.id })).toHaveLength(1)
    await payload.delete({ collection: 'orders', id: order.id })
    expect(await invoicesOf({ order: order.id })).toHaveLength(0)
  })

  it("refuses to send a reverse-charge bill without the customer's VAT ID", async () => {
    await settings({ vatRate: '19' })
    expect(await refusal(sentBill(withAddress, { vatMode: 'reverse_charge' }))).toMatch(
      /VAT ID before sending a reverse-charge bill/,
    )
  })

  it('creates missing invoices once seller details are filled in', async () => {
    const settings0 = await payload.findGlobal({ slug: 'shop-settings' })
    expect(settings0.invoice?.invoicingSince).toBeTruthy()
    await settings({ invoice: { ...seller, iban: null } })
    const order = await pay(await createOrder(12000, [openPayment(12000)]), 0)
    expect(await invoicesOf({ order: order.id })).toHaveLength(0)
    await settings({ invoice: seller })
    const { issued } = await issueMissingInvoices(payload)
    expect(issued).toBeGreaterThanOrEqual(1)
    const [invoice] = await invoicesOf({ order: order.id })
    expect(invoice).toMatchObject({ kind: 'invoice', amount: 12000 })
    // Running it again issues nothing new for this order.
    await issueMissingInvoices(payload)
    expect(await invoicesOf({ order: order.id })).toHaveLength(1)
  })

  it('never invoices payments before invoicing started', async () => {
    const started = (await payload.findGlobal({ slug: 'shop-settings' })).invoice?.invoicingSince
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: { invoice: { ...seller, iban: null, invoicingSince: '2999-01-01T00:00:00.000Z' } },
      context: { shopSystem: true },
    })
    const order = await pay(await createOrder(13000, [openPayment(13000)]), 0)
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: { invoice: { ...seller, invoicingSince: '2999-01-01T00:00:00.000Z' } },
      context: { shopSystem: true },
    })
    await issueMissingInvoices(payload)
    expect(await invoicesOf({ order: order.id })).toHaveLength(0)
    const stored = await payload.findByID({ collection: 'orders', id: order.id, depth: 0 })
    expect((await invoiceStatus(payload, { type: 'order', doc: stored }))[0].problem).toBe(
      'beforeInvoicing',
    )
    // Back to the real start, so no later save invoices old payments of other tests.
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: { invoice: { ...seller, invoicingSince: started ?? null } },
      context: { shopSystem: true },
    })
  })

  it("describes each payment's invoice for the owner", () => {
    const base = { key: 'k', amount: 12000, paidAt: '2026-12-07T10:00:00.000Z' }
    expect(
      invoiceStatusText({ ...base, invoice: { id: 1, number: 'RE-2026-0001' }, problem: null }),
    ).toBe('Invoice RE-2026-0001 (€120.00)')
    expect(invoiceStatusText({ ...base, invoice: null, problem: 'refund' })).toMatch(
      /^No invoice for €120.00: .*refund/i,
    )
  })

  it("leaves the admin's request without the system flag after issuing", async () => {
    const bill = await sentBill(withAddress)
    await authTransaction(payload, async (req) => {
      await payload.update({
        collection: 'bills',
        id: bill.id,
        data: { manualPayments: [transfer(20000, true)] },
        req,
        ...asAdmin(),
      })
      expect(req.context.shopSystem).toBeUndefined()
    })
    expect(await invoicesOf({ bill: bill.id })).toHaveLength(1)
  })

  it('still refuses to delete a bill with recorded payments when it has a test invoice', async () => {
    const bill = await sentBill(withAddress)
    await payload.update({
      collection: 'bills',
      id: bill.id,
      data: { manualPayments: [transfer(20000, true)] },
      ...asAdmin(),
    })
    expect(await invoicesOf({ bill: bill.id })).toHaveLength(1)
    expect(
      await refusal(payload.delete({ collection: 'bills', id: bill.id, ...asAdmin() })),
    ).toMatch(/payment activity/)
    expect(await invoicesOf({ bill: bill.id })).toHaveLength(1)
  })

  it('cannot duplicate an order (its payments and invoices belong to it alone)', async () => {
    const order = await createOrder(10000, [])
    await expect(
      payload.duplicate({ collection: 'orders', id: order.id, ...asAdmin() }),
    ).rejects.toThrow()
  })
})
