// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import type { Customer, Invoice, Order, ShopSetting, User } from '@/payload-types'

let payload: Payload
let admin: User
let customerA: Customer
let customerB: Customer
let order: Order
let invoice: Invoice
let previousSettings: ShopSetting
const stamp = randomUUID().slice(0, 8)
const system = { overrideAccess: true, context: { shopSystem: true } } as const
const asCustomer = (customer: Customer) => ({
  user: { ...customer, collection: 'customers' as const },
  overrideAccess: false,
})
const asAdmin = () => ({ user: { ...admin, collection: 'users' as const }, overrideAccess: false })

const customerData = (label: string) => ({
  email: `invoices-access-${label}-${stamp}@example.test`,
  password: `Invoices access password ${stamp}!`,
  firstName: 'Test',
  lastName: `Customer ${label}`,
  businessConfirmedAt: new Date().toISOString(),
  _verified: true,
})

const invoiceData = (key: string) => ({
  number: `TEST-ACCESS-${stamp}-${key}`,
  kind: 'invoice' as const,
  testMode: true,
  customer: customerA.id,
  order: order.id,
  paymentKey: `test:${stamp}:${key}`,
  issuedAt: new Date().toISOString(),
  paidAt: new Date().toISOString(),
  paymentMethod: 'stripe' as const,
  locale: 'de' as const,
  data: { version: 1 },
  amount: 10000,
})

describe('invoice access', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    previousSettings = await payload.findGlobal({ slug: 'shop-settings' })
    customerA = await payload.create({ collection: 'customers', data: customerData('a') })
    customerB = await payload.create({ collection: 'customers', data: customerData('b') })
    admin = await payload.create({
      collection: 'users',
      data: {
        email: `invoices-access-admin-${stamp}@example.test`,
        password: `Invoices access admin ${stamp}!`,
        firstName: 'Shop',
        lastName: 'Admin',
      },
    })
    order = await payload.create({
      collection: 'orders',
      data: {
        customer: customerA.id,
        locale: 'de',
        status: 'awaiting_payment',
        snapshot: { total: 10000 },
      },
      ...system,
    })
    invoice = await payload.create({ collection: 'invoices', data: invoiceData('a'), ...system })
  })

  afterAll(async () => {
    await payload.delete({
      collection: 'invoices',
      where: { order: { equals: order.id } },
      ...system,
    })
    await payload.delete({ collection: 'orders', id: order.id, ...system })
    await payload.delete({
      collection: 'customers',
      where: { id: { in: [customerA.id, customerB.id] } },
    })
    await payload.delete({ collection: 'users', id: admin.id })
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: { invoice: previousSettings.invoice ?? {} },
      context: { shopSystem: true },
    })
  })

  it('lets a customer read only their own invoices', async () => {
    const own = await payload.find({ collection: 'invoices', ...asCustomer(customerA) })
    expect(own.docs.map((doc) => doc.id)).toContain(invoice.id)
    const foreign = await payload.find({ collection: 'invoices', ...asCustomer(customerB) })
    expect(foreign.docs).toHaveLength(0)
    await expect(
      payload.findByID({ collection: 'invoices', id: invoice.id, ...asCustomer(customerB) }),
    ).rejects.toThrow()
  })

  it('hides invoices from visitors', async () => {
    await expect(payload.find({ collection: 'invoices', overrideAccess: false })).rejects.toThrow()
  })

  it('lets nobody create, update or delete invoices through the API', async () => {
    for (const options of [asAdmin(), asCustomer(customerA)]) {
      await expect(
        payload.create({
          collection: 'invoices',
          data: invoiceData(`x${Math.random()}`),
          ...options,
        }),
      ).rejects.toThrow()
      await expect(
        payload.update({ collection: 'invoices', id: invoice.id, data: { amount: 1 }, ...options }),
      ).rejects.toThrow()
      await expect(
        payload.delete({ collection: 'invoices', id: invoice.id, ...options }),
      ).rejects.toThrow()
    }
  })

  it('allows only filling the PDF once', async () => {
    const fresh = await payload.create({
      collection: 'invoices',
      data: invoiceData('b'),
      ...system,
    })
    await expect(
      payload.update({ collection: 'invoices', id: fresh.id, data: { amount: 1 }, ...system }),
    ).rejects.toThrow(/cannot be changed/)
    const pdf = {
      fileName: '2026/x.pdf',
      sha256: 'a'.repeat(64),
      size: 1000,
      renderedAt: new Date().toISOString(),
    }
    const filled = await payload.update({
      collection: 'invoices',
      id: fresh.id,
      data: { pdf },
      ...system,
    })
    expect(filled.pdf?.sha256).toBe(pdf.sha256)
    await expect(
      payload.update({
        collection: 'invoices',
        id: fresh.id,
        data: { pdf: { ...pdf, sha256: 'b'.repeat(64) } },
        ...system,
      }),
    ).rejects.toThrow(/cannot be changed/)
  })

  it('keeps invoice details from customers and visitors', async () => {
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: { invoice: { legalName: `Rheino Test ${stamp}` } },
    })
    const visitor = await payload.findGlobal({ slug: 'shop-settings', overrideAccess: false })
    expect(visitor).not.toHaveProperty('invoice')
    const customer = await payload.findGlobal({
      slug: 'shop-settings',
      ...asCustomer(customerA),
    })
    expect(customer).not.toHaveProperty('invoice')
    const owner = await payload.findGlobal({ slug: 'shop-settings', ...asAdmin() })
    expect(owner.invoice?.legalName).toBe(`Rheino Test ${stamp}`)
  })
})
