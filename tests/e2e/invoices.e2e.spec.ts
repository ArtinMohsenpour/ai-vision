import { randomUUID } from 'node:crypto'
import { unlink } from 'node:fs/promises'
import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import type { Payload } from 'payload'

import type { Customer, Invoice, ShopSetting } from '../../src/payload-types.js'
import { login } from '../helpers/login'
import { getLocalTestPayload, seedTestUser } from '../helpers/seedUser'

const system = { overrideAccess: true, context: { shopSystem: true } } as const

const seller = {
  legalName: 'Rheino E2E',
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

async function seedCustomer(payload: Payload) {
  const password = `Invoices test ${randomUUID()}!`
  const customer = await payload.create({
    collection: 'customers',
    data: {
      email: `e2e-invoices-${randomUUID()}@example.test`,
      password,
      firstName: 'Invoice',
      lastName: 'Tester',
      company: 'Café am Dom',
      address: { street: 'Domkloster 4', postalCode: '50667', city: 'Köln' },
      businessConfirmedAt: new Date().toISOString(),
      _verified: true,
    },
    disableVerificationEmail: true,
  })
  return { customer, password }
}

/** A paid order with its invoice, issued by the same hooks as a Stripe webhook. */
async function paidOrder(payload: Payload, customer: Customer) {
  const order = await payload.create({
    collection: 'orders',
    data: {
      customer: customer.id,
      locale: 'en',
      status: 'awaiting_payment',
      snapshot: {
        serviceTitle: 'Websites',
        baseName: 'Starter website',
        basePrice: 20000,
        subtotal: 20000,
        vatRate: 0,
        vat: 0,
        total: 20000,
        deliveryDays: 7,
      },
      payments: [
        {
          kind: 'full',
          status: 'open',
          amount: 20000,
          refunded: 0,
          checkoutSessionId: `cs_test_${randomUUID()}`,
          expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
        },
      ],
    },
    ...system,
  })
  await payload.update({
    collection: 'orders',
    id: order.id,
    data: {
      payments: order.payments!.map((payment) => ({
        ...payment,
        status: 'paid' as const,
        paidAt: new Date().toISOString(),
      })),
    },
    ...system,
  })
  const { docs } = await payload.find({
    collection: 'invoices',
    where: { order: { equals: order.id } },
    depth: 0,
  })
  expect(docs).toHaveLength(1)
  return { order, invoice: docs[0] as Invoice }
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/en/login')
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/en\/account$/)
}

test.describe('Invoices', () => {
  test.describe.configure({ mode: 'serial' })
  let payload: Payload
  let previous: ShopSetting
  const customers: number[] = []
  const invoices: number[] = []

  test.beforeAll(async () => {
    payload = await getLocalTestPayload()
    previous = await payload.findGlobal({ slug: 'shop-settings' })
    await payload.updateGlobal({ slug: 'shop-settings', data: { vatRate: '0', invoice: seller } })
  })

  test.afterAll(async () => {
    // The dev server stored the PDFs in its own private folder.
    for (const id of invoices) {
      const invoice = await payload.findByID({
        collection: 'invoices',
        id,
        depth: 0,
        disableErrors: true,
      })
      if (invoice?.pdf?.fileName)
        await unlink(path.join(process.cwd(), 'private/invoices', invoice.pdf.fileName)).catch(
          () => {},
        )
    }
    if (customers.length) {
      await payload.delete({ collection: 'orders', where: { customer: { in: customers } } })
      await payload.delete({ collection: 'customers', where: { id: { in: customers } } })
    }
    // As the system: only it may reset "Invoicing started".
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: { vatRate: previous.vatRate, invoice: previous.invoice ?? {} },
      context: { shopSystem: true },
    })
    await payload.destroy()
  })

  test('the customer finds the invoice in the account and downloads it', async ({ page }) => {
    const { customer, password } = await seedCustomer(payload)
    customers.push(customer.id)
    const { order, invoice } = await paidOrder(payload, customer)
    invoices.push(invoice.id)

    await signIn(page, customer.email, password)
    await page.getByRole('link', { name: 'Invoices' }).click()
    await expect(page).toHaveURL(/\/en\/account\/invoices$/)
    await expect(page.getByRole('link', { name: 'Invoices' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    const row = page.locator('[data-invoice-row]').filter({ hasText: invoice.number })
    await expect(row).toContainText('Invoice')
    await expect(row).toContainText('Order')
    await expect(row).toContainText('Test')
    const href = await row.getByRole('link').getAttribute('href')
    expect(href).toBe(`/api/invoice-pdf/${invoice.id}`)

    const pdf = await page.request.get(href!)
    expect(pdf.status()).toBe(200)
    expect(pdf.headers()['content-type']).toBe('application/pdf')
    expect(pdf.headers()['content-disposition']).toContain(`${invoice.number}.pdf`)
    expect((await pdf.body()).subarray(0, 5).toString('latin1')).toBe('%PDF-')

    await page.goto(`/en/account/orders/${order.id}`)
    await expect(
      page.getByRole('link', { name: `Download invoice ${invoice.number}` }),
    ).toHaveAttribute('href', href!)

    // Phone width: no sideways scrolling on the list.
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto('/en/account/invoices')
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true)

    // Signed out, the same link finds nothing.
    await page.context().clearCookies()
    expect((await page.request.get(href!)).status()).toBe(404)
  })

  test('another customer cannot download the invoice; the admin can', async ({ page, baseURL }) => {
    const { customer } = await seedCustomer(payload)
    const { customer: other, password } = await seedCustomer(payload)
    customers.push(customer.id, other.id)
    const { invoice } = await paidOrder(payload, customer)
    invoices.push(invoice.id)

    await signIn(page, other.email, password)
    expect((await page.request.get(`/api/invoice-pdf/${invoice.id}`)).status()).toBe(404)
    await page.goto('/en/account/invoices')
    await expect(page.getByText('No invoices yet')).toBeVisible()

    await page.context().clearCookies()
    const admin = await seedTestUser(payload)
    try {
      await login({ page, user: admin, serverURL: baseURL })
      // As the browser downloads it from the admin: Payload accepts the admin cookie only from a
      // same-origin browser request (Sec-Fetch-Site).
      const pdf = await page.evaluate(async (url) => {
        const response = await fetch(url)
        const bytes = new Uint8Array(await response.arrayBuffer())
        return {
          status: response.status,
          type: response.headers.get('content-type'),
          start: String.fromCharCode(...bytes.slice(0, 5)),
        }
      }, `/api/invoice-pdf/${invoice.id}`)
      expect(pdf).toEqual({ status: 200, type: 'application/pdf', start: '%PDF-' })
    } finally {
      await payload.delete({ collection: 'users', id: admin.id })
    }
  })
})
