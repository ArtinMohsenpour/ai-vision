import { randomUUID } from 'node:crypto'
import { expect, test, type Locator, type Page } from '@playwright/test'
import type { Payload } from 'payload'
import Stripe from 'stripe'

import type { Bill, Customer } from '../../src/payload-types.js'
import { login } from '../helpers/login'
import { getLocalTestPayload, seedTestUser } from '../helpers/seedUser'
import { shopFixture } from '../helpers/shop'

type BillData = Omit<Bill, 'id' | 'createdAt' | 'updatedAt'>

const system = { overrideAccess: true, context: { shopSystem: true } } as const
const stamp = randomUUID().slice(0, 8)
const stripeReady = Boolean(
  process.env.STRIPE_SECRET_KEY?.startsWith('sk_test_') && process.env.STRIPE_WEBHOOK_SECRET,
)

/** Two lines at 19 % VAT: 3.5 h × 80,00 € = 280,00 € and a fixed 12,00 €. */
const TOTAL = 34748

async function seedCustomer(payload: Payload, label: string) {
  const password = `Bills test ${randomUUID()}!`
  const customer = await payload.create({
    collection: 'customers',
    data: {
      email: `e2e-bills-${label}-${stamp}-${randomUUID().slice(0, 6)}@example.test`,
      password,
      firstName: 'Bill',
      lastName: label === 'other' ? 'Other' : 'Tester',
      businessConfirmedAt: new Date().toISOString(),
      // Reverse-charge bills need the customer's VAT ID.
      vatId: 'ATU12345678',
      _verified: true,
    },
    disableVerificationEmail: true,
  })
  return { customer, password }
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/en/login')
  // The login form is server-rendered. Wait for its controls to respond before typing.
  const hidePassword = page.getByRole('button', { name: 'Hide password' })
  await expect(async () => {
    if (!(await hidePassword.isVisible()))
      await page.getByRole('button', { name: 'Show password' }).click()
    await expect(hidePassword).toBeVisible({ timeout: 500 })
  }).toPass({ timeout: 10_000 })
  await hidePassword.click()
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/en\/account$/)
}

/** Picks a Payload select or relationship option by typing into its search field. */
async function choose(field: Locator, search: string, option: string | RegExp) {
  await field.locator('.rs__control').click()
  await field.locator('input').fill(search)
  await field.page().locator('.rs__option', { hasText: option }).first().click()
}

const noHorizontalScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

test.describe('Bills', () => {
  test.describe.configure({ mode: 'serial' })
  let payload: Payload
  let admin: Awaited<ReturnType<typeof seedTestUser>>
  let owner: Awaited<ReturnType<typeof seedCustomer>>
  let other: Awaited<ReturnType<typeof seedCustomer>>
  const customers: number[] = []
  const stripeSessions: string[] = []
  let bill: Bill

  test.beforeAll(async () => {
    payload = await getLocalTestPayload()
    admin = await seedTestUser(payload)
    owner = await seedCustomer(payload, 'owner')
    other = await seedCustomer(payload, 'other')
    customers.push(owner.customer.id, other.customer.id)
  })

  test.afterAll(async () => {
    try {
      // Test-mode Stripe objects of this run: close the payment page, remove the customer.
      if (stripeReady) {
        const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!)
        for (const id of stripeSessions) await stripe.checkout.sessions.expire(id).catch(() => {})
        const { docs } = await payload.find({
          collection: 'customers',
          where: { id: { in: customers } },
          select: { stripeCustomerId: true },
          depth: 0,
        })
        for (const { stripeCustomerId } of docs)
          if (stripeCustomerId) await stripe.customers.del(stripeCustomerId).catch(() => {})
      }
      await payload.delete({ collection: 'stripe-events', where: { eventId: { like: stamp } } })
      // Fixtures with payment activity require system cleanup.
      await payload.delete({
        collection: 'bills',
        where: { customer: { in: customers } },
        ...system,
      })
      // Deleting a customer also deletes their quote requests.
      await payload.delete({ collection: 'customers', where: { id: { in: customers } } })
      await payload.delete({ collection: 'users', id: admin.id })
    } finally {
      await payload.destroy()
    }
  })

  /** A sent bill of `customer`, written as the system (which may set its own `sentAt`). */
  const sentBill = (customer: Customer, data: Partial<BillData> = {}) =>
    payload.create({
      collection: 'bills',
      data: {
        customer: customer.id,
        status: 'sent',
        vatMode: 'shop',
        title: 'Website-Pflege',
        lines: [{ title: 'Pflege', pricing: 'fixed', amount: 10000 }],
        ...data,
      } as BillData,
      depth: 0,
      ...system,
    })

  test('the admin creates and sends a bill on a phone', async ({ page, baseURL, request }) => {
    test.setTimeout(120_000)
    page.setDefaultTimeout(15_000)
    const shop = await shopFixture(request)
    try {
      await shop.settings({ vatRate: '19' })
      await page.setViewportSize({ width: 390, height: 844 })
      await login({ page, user: admin, serverURL: baseURL })
      await page.goto('/admin/collections/bills/create')

      await choose(page.locator('#field-customer'), owner.customer.email, owner.customer.email)
      await page.locator('#field-title').fill('Wartung November')

      await page.getByRole('button', { name: 'Add Line' }).click()
      await page.locator('#field-lines__0__title').fill('Updates')
      await page.locator('#field-lines__0__hours').fill('3.5')
      await page.locator('#field-lines__0__hourlyRate').fill('80,00')

      await page.getByRole('button', { name: 'Add Line' }).click()
      await page.locator('#field-lines__1__title').fill('Domain')
      await choose(page.locator('#field-lines__1__pricing'), 'Fixed', 'Fixed amount')
      await page.locator('#field-lines__1__amount').fill('12,00')

      await expect(page.getByRole('region', { name: 'Bill totals' })).toContainText(/347,48\s*€/)
      const created = page.waitForResponse(
        (res) => res.request().method() === 'POST' && new URL(res.url()).pathname === '/api/bills',
      )
      await page.getByRole('button', { name: 'Save', exact: true }).click()
      expect((await created).status()).toBe(201)
      await expect(page).toHaveURL(/\/admin\/collections\/bills\/\d+$/)
      const id = Number(new URL(page.url()).pathname.split('/').at(-1))

      const summary = page.getByRole('region', { name: 'Bill totals' })
      await expect(summary).toContainText(/292\s*€/)
      await expect(summary).toContainText(/55,48\s*€/)
      await expect(summary).toContainText(/347,48\s*€/)
      await expect(page.locator('#field-lines__0__hourlyRate')).toBeEnabled()
      expect(await noHorizontalScroll(page)).toBe(true)

      await choose(page.locator('#field-status'), 'Sent', 'Sent')
      const sent = page.waitForResponse(
        (res) =>
          res.request().method() === 'PATCH' && new URL(res.url()).pathname === `/api/bills/${id}`,
      )
      await page.getByRole('button', { name: 'Save', exact: true }).click()
      expect((await sent).status()).toBe(200)

      bill = await payload.findByID({ collection: 'bills', id, depth: 0 })
      expect(bill).toMatchObject({
        status: 'sent',
        customer: owner.customer.id,
        title: 'Wartung November',
        subtotal: 29200,
        vatRate: 19,
        vat: 5548,
        total: TOTAL,
        paymentStatus: 'unpaid',
      })
      expect(bill.number).toMatch(/^Z-\d{4}-\d{4,}$/)
      expect(bill.sentAt).toBeTruthy()

      // Once sent, the content is read-only, and the screen still fits the phone.
      await page.reload()
      await expect(page.locator('#field-lines__0__title')).toBeDisabled()
      await expect(page.locator('#field-lines__0__hours')).toBeDisabled()
      await expect(page.locator('#field-lines__1__amount')).toBeDisabled()
      await expect(page.locator('#field-title')).toBeDisabled()
      expect(await noHorizontalScroll(page)).toBe(true)
    } finally {
      await shop.cleanup()
    }
  })

  test('the customer sees the bill with all details', async ({ page }) => {
    const number = bill.number!
    await signIn(page, owner.customer.email, owner.password)
    await page.getByRole('link', { name: 'Payments' }).click()
    await expect(page).toHaveURL(/\/en\/account\/payments$/)
    await expect(page.getByRole('link', { name: 'Payments' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    const row = page.locator('[data-bill-row]', { hasText: number })
    await expect(row).toContainText('Wartung November')
    await expect(row).toContainText('Open')
    await expect(row).toContainText('€347.48')

    await row.getByRole('link', { name: `View payment request ${number}` }).click()
    await expect(page).toHaveURL(new RegExp(`/en/account/payments/${bill.id}$`))
    await expect(page.getByRole('heading', { name: 'Wartung November' })).toBeVisible()
    await expect(page.getByText(`Payment request ${number}`)).toBeVisible()
    const lines = page.locator('[data-bill-lines] > li')
    await expect(lines).toHaveCount(2)
    await expect(lines.nth(0)).toContainText('Updates')
    await expect(lines.nth(0)).toContainText('3.5 h × €80.00')
    await expect(lines.nth(0)).toContainText('€280')
    await expect(lines.nth(1)).toContainText('Domain')
    await expect(lines.nth(1)).toContainText('Fixed price')
    await expect(lines.nth(1)).toContainText('€12')
    const totals = page.locator('[data-bill-totals]')
    await expect(totals).toContainText('€292')
    await expect(totals).toContainText('VAT 19%')
    await expect(totals).toContainText('€55.48')
    await expect(totals).toContainText('€347.48')
    await expect(page.getByRole('checkbox', { name: /I order as a business/ })).toBeVisible()
    await expect(page.getByRole('link', { name: /terms and conditions/ })).toHaveAttribute(
      'href',
      '/en/terms',
    )
    await expect(page.getByRole('button', { name: 'Pay €347.48' })).toBeVisible()

    // German: a payment request ("Zahlungsanforderung"), never an invoice ("Rechnung"). The
    // account menu's own "Rechnungen" item (the real invoices) is not part of the bill.
    await page.goto(`/account/payments/${bill.id}`)
    const portal = page.getByRole('main')
    await expect(portal.getByText(`Zahlungsanforderung ${number}`)).toBeVisible()
    await expect(portal).toContainText(/3,5 h × 80,00\s€/)
    await expect(portal).toContainText('Festpreis')
    await expect(page.locator('[data-bill-detail]')).not.toContainText('Rechnung')
    await expect(page.getByRole('button', { name: /347,48\s€ bezahlen/ })).toBeVisible()
    await page.goto('/account/payments')
    await expect(portal.locator('[data-bill-row]', { hasText: number })).toContainText('Offen')
    await expect(page.locator('section[aria-labelledby="bills-heading"]')).not.toContainText(
      'Rechnung',
    )

    // The number of the real invoice is the only "Rechnung" on the page.
    await payload.update({
      collection: 'bills',
      id: bill.id,
      data: { invoiceNumber: 'RE-2026-0042' },
    })
    const detail = page.locator('[data-bill-detail]')
    await page.goto(`/account/payments/${bill.id}`)
    await expect(detail).toContainText('Rechnung Nr. RE-2026-0042')
    expect((await detail.innerText()).match(/Rechnung/g)).toHaveLength(1)
    await page.goto(`/en/account/payments/${bill.id}`)
    await expect(detail).toContainText('Invoice no. RE-2026-0042')
    expect((await detail.innerText()).match(/invoice/gi)).toHaveLength(1)
  })

  test('the payments pages fit a phone in German and English', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await signIn(page, owner.customer.email, owner.password)
    for (const path of [
      '/account/payments',
      `/account/payments/${bill.id}`,
      '/en/account/payments',
      `/en/account/payments/${bill.id}`,
    ]) {
      await page.goto(path)
      await expect(page.getByRole('main')).toBeVisible()
      expect(await noHorizontalScroll(page), path).toBe(true)
    }
  })

  test('the customer pays through Stripe and the webhook marks it paid', async ({
    page,
    request,
  }) => {
    test.skip(
      !stripeReady,
      'Needs a Stripe test key (sk_test_…) and STRIPE_WEBHOOK_SECRET in .env to open a real test Checkout.',
    )
    test.setTimeout(90_000)
    await signIn(page, owner.customer.email, owner.password)
    await page.goto(`/en/account/payments/${bill.id}`)
    await page.getByRole('checkbox', { name: /I order as a business/ }).check()
    await page.getByRole('button', { name: 'Pay €347.48' }).click()
    await page.waitForURL(/^https:\/\/checkout\.stripe\.com\//, { timeout: 30_000 })

    const opened = await payload.findByID({ collection: 'bills', id: bill.id, depth: 0 })
    const payment = opened.payments?.at(-1)
    expect(payment).toMatchObject({ status: 'open', amount: TOTAL })
    const sessionId = payment!.checkoutSessionId!
    stripeSessions.push(sessionId)
    expect(page.url()).toBe(payment!.checkoutUrl)

    // Coming back from Stripe changes nothing: the page waits for the webhook.
    await page.goto(`/en/account/payments/${bill.id}?checkout=return`)
    await expect(page.getByText("We're confirming your payment with Stripe")).toBeVisible()
    await expect(page.getByRole('button', { name: /^Pay / })).toHaveCount(0)
    const returned = await payload.findByID({ collection: 'bills', id: bill.id, depth: 0 })
    expect(returned.paymentStatus).toBe('unpaid')
    expect(returned.payments?.at(-1)?.status).toBe('open')

    const body = JSON.stringify({
      id: `evt_test_${stamp}_paid`,
      object: 'event',
      type: 'checkout.session.completed',
      livemode: false,
      created: Math.floor(Date.now() / 1000),
      data: {
        object: {
          id: sessionId,
          object: 'checkout.session',
          payment_status: 'paid',
          amount_total: TOTAL,
          payment_intent: `pi_test_${stamp}`,
          metadata: { billId: String(bill.id), kind: 'bill' },
          customer_details: {
            name: 'Bill Tester',
            business_name: 'Muster GmbH',
            address: {
              line1: 'Rheinufer 1',
              line2: null,
              postal_code: '50667',
              city: 'Köln',
              country: 'DE',
            },
            tax_ids: [],
          },
        },
      },
    })
    const signature = Stripe.webhooks.generateTestHeaderString({
      payload: body,
      secret: process.env.STRIPE_WEBHOOK_SECRET!,
    })
    const delivered = await request.post('/api/stripe/webhook', {
      data: body,
      headers: { 'content-type': 'application/json', 'stripe-signature': signature },
    })
    expect(delivered.status()).toBe(200)

    await expect(page.getByText('Payment received')).toBeVisible({ timeout: 20_000 })
    await expect(page.locator('[data-bill-status]')).toHaveText(/^Paid/)
    await expect(page.getByRole('button', { name: /^Pay / })).toHaveCount(0)
    await expect(page.getByRole('checkbox', { name: /I order as a business/ })).toHaveCount(0)
    await expect(page.locator('address')).toContainText('Muster GmbH')
    const settled = await payload.findByID({ collection: 'bills', id: bill.id, depth: 0 })
    expect(settled).toMatchObject({ paymentStatus: 'paid', amountPaid: TOTAL, balanceDue: 0 })

    await page.goto('/en/account/payments')
    await expect(page.locator('[data-bill-row]', { hasText: bill.number! })).toContainText(
      /Paid on/,
    )
  })

  test('another customer gets 404 on the bill', async ({ page }) => {
    await signIn(page, other.customer.email, other.password)
    const response = await page.goto(`/en/account/payments/${bill.id}`)
    expect(response?.status()).toBe(404)
    await page.goto('/en/account/payments')
    await expect(page.getByRole('main')).toContainText('No open payments.')
    await expect(page.getByText(bill.number!)).toHaveCount(0)
  })

  test('a draft bill is not listed, open ones come first', async ({ page }) => {
    const { customer, password } = await seedCustomer(payload, 'list')
    customers.push(customer.id)
    const open = await sentBill(customer, {
      title: 'Offene Pflege',
      sentAt: '2026-11-01T09:00:00.000Z',
    })
    const paid = await sentBill(customer, {
      title: 'Bezahlte Pflege',
      sentAt: '2026-11-20T09:00:00.000Z',
    })
    await payload.update({
      collection: 'bills',
      id: paid.id,
      data: {
        manualPayments: [
          { amount: paid.total!, method: 'bank_transfer', date: '2026-11-22T00:00:00.000Z' },
        ],
      },
    })
    const cancelled = await sentBill(customer, {
      title: 'Stornierte Pflege',
      sentAt: '2026-11-10T09:00:00.000Z',
    })
    await payload.update({ collection: 'bills', id: cancelled.id, data: { status: 'cancelled' } })
    const draft = await payload.create({
      collection: 'bills',
      data: {
        customer: customer.id,
        status: 'draft',
        vatMode: 'shop',
        title: 'Entwurf',
        lines: [{ title: 'Noch offen', pricing: 'fixed', amount: 5000 }],
      },
      depth: 0,
    })

    await signIn(page, customer.email, password)
    await page.goto('/en/account/payments')
    const rows = page.locator('[data-bill-row]')
    await expect(rows).toHaveText([
      /Offene Pflege.*Open/s,
      /Bezahlte Pflege.*Paid on/s,
      /Stornierte Pflege.*Cancelled/s,
    ])
    await expect(page.getByText(draft.number!)).toHaveCount(0)
    await expect(page.getByText('Entwurf')).toHaveCount(0)
    expect(open.number).toBeTruthy()

    const response = await page.goto(`/en/account/payments/${draft.id}`)
    expect(response?.status()).toBe(404)
    await page.goto(`/en/account/payments/${cancelled.id}`)
    await expect(page.locator('[data-bill-status]')).toHaveText('Cancelled')
    await expect(page.getByRole('button', { name: /^Pay / })).toHaveCount(0)
  })

  test('a request shows every sent bill created for it, never a draft', async ({
    page,
    request: api,
    baseURL,
  }) => {
    test.setTimeout(90_000)
    // Reverse charge can be sent only while the shop charges 19 % VAT.
    const shop = await shopFixture(api)
    try {
      await shop.settings({ vatRate: '19' })
      await requestWithBills(page, baseURL)
    } finally {
      await shop.cleanup()
    }
  })

  test('the admin cancels an unpaid bill and can delete it from the document menu', async ({
    page,
    baseURL,
  }) => {
    const unused = await sentBill(owner.customer)
    await login({ page, user: admin, serverURL: baseURL })
    await page.goto(`/admin/collections/bills/${unused.id}`)
    await choose(page.locator('#field-status'), 'Cancelled', 'Cancelled')
    const saved = page.waitForResponse(
      (res) =>
        res.request().method() === 'PATCH' &&
        new URL(res.url()).pathname === `/api/bills/${unused.id}`,
    )
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    expect((await (await saved).json()).doc.status).toBe('cancelled')
    await page.locator('.doc-controls__popup .popup__trigger-wrap button').click()
    await page.locator('#action-delete').click()
    await page.locator('#confirm-action').click()
    await expect(page).toHaveURL((url) => url.pathname === '/admin/collections/bills')
    expect(
      await payload.findByID({ collection: 'bills', id: unused.id, disableErrors: true }),
    ).toBeNull()
  })

  async function requestWithBills(page: Page, baseURL: string | undefined) {
    const request = await payload.create({
      collection: 'quote-requests',
      data: {
        customer: owner.customer.id,
        status: 'answered',
        projectStatus: 'quote_only',
        serviceTitle: 'Website',
        serviceSlug: 'websites',
        locale: 'en',
        description: 'A website for our bakery with a menu and opening hours.',
        reply: 'Thank you, here is our offer.',
      },
      depth: 0,
    })
    const sent = await sentBill(owner.customer, {
      quoteRequest: request.id,
      title: 'Bakery website',
      vatMode: 'reverse_charge',
    })
    await login({ page, user: admin, serverURL: baseURL })
    await page.goto(`/admin/collections/quote-requests/${request.id}`)
    await page.locator('#field-bills .doc-drawer__toggler').first().click()
    const drawer = page.locator('.doc-drawer').last()
    await drawer.locator('#field-number').fill('MAINT-' + stamp)
    await drawer.locator('#field-title').fill('Bakery maintenance')
    await drawer.getByRole('button', { name: 'Add Line' }).click()
    await drawer.locator('#field-lines__0__title').fill('Monthly support')
    await choose(drawer.locator('#field-lines__0__pricing'), 'Fixed', 'Fixed amount')
    await drawer.locator('#field-lines__0__amount').fill('50')
    await choose(drawer.locator('#field-vatMode'), '0 % VAT', '0 % VAT')
    await choose(drawer.locator('#field-status'), 'Sent', 'Sent')
    const created = page.waitForResponse(
      (res) => res.request().method() === 'POST' && new URL(res.url()).pathname === '/api/bills',
    )
    await drawer.getByRole('button', { name: 'Save', exact: true }).click()
    const response = await created
    expect(response.status()).toBe(201)
    const second: Bill = (await response.json()).doc
    expect(second).toMatchObject({ number: 'MAINT-' + stamp, total: 5000, status: 'sent' })
    const draft = await payload.create({
      collection: 'bills',
      data: {
        customer: owner.customer.id,
        quoteRequest: request.id,
        status: 'draft',
        vatMode: 'shop',
        title: 'Bakery extras draft',
        lines: [{ title: 'Gallery', pricing: 'fixed', amount: 5000 }],
      },
      depth: 0,
    })

    await signIn(page, owner.customer.email, owner.password)
    await page.goto(`/en/account/requests/${request.id}`)
    for (const bill of [sent, second]) {
      await page.getByRole('link', { name: `Payment request ${bill.number}` }).click()
      await expect(page).toHaveURL(`/en/account/payments/${bill.id}`)
      await expect(page.getByRole('button', { name: /^Pay / })).toBeEnabled()
      await page.getByRole('link', { name: `Request ${request.number}` }).click()
    }
    const link = page.getByRole('link', { name: `Payment request ${sent.number}` })
    await expect(link).toHaveAttribute('href', `/en/account/payments/${sent.id}`)
    await expect(page.getByText(draft.number!)).toHaveCount(0)
    await expect(page.getByText('Bakery extras draft')).toHaveCount(0)

    await link.click()
    await expect(page).toHaveURL(new RegExp(`/en/account/payments/${sent.id}$`))
    await expect(page.getByRole('heading', { name: 'Bakery website' })).toBeVisible()
    // Reverse charge: no VAT line, the note instead.
    await expect(page.locator('[data-bill-totals]')).not.toContainText('VAT 19%')
    await expect(page.getByRole('main')).toContainText(
      'No VAT: the recipient owes the tax (reverse charge)',
    )
    await expect(page.getByRole('link', { name: `Request ${request.number}` })).toHaveAttribute(
      'href',
      `/en/account/requests/${request.id}`,
    )
  }
})
