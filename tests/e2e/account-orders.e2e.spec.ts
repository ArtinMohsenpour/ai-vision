import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import type { Payload } from 'payload'

import type { Customer, Order } from '../../src/payload-types.js'
import { login } from '../helpers/login'
import { getLocalTestPayload, seedTestUser } from '../helpers/seedUser'

const system = { overrideAccess: true, context: { shopSystem: true } } as const
const snapshot = {
  serviceTitle: 'Website',
  serviceSlug: 'websites',
  baseName: 'Simple website',
  basePrice: 20000,
  baseDays: 7,
  extras: [{ extraId: 'cms', title: 'CMS', price: 35000, days: 5 }],
  subtotal: 55000,
  vatRate: 19,
  vat: 10450,
  total: 65450,
  depositPercent: 0,
  depositNet: 0,
  deliveryDays: 12,
}

async function seedCustomer(payload: Payload) {
  const password = `Account orders test ${randomUUID()}!`
  const customer = await payload.create({
    collection: 'customers',
    data: {
      email: `e2e-orders-${randomUUID()}@example.test`,
      password,
      firstName: 'Order',
      lastName: 'Tester',
      businessConfirmedAt: new Date().toISOString(),
      _verified: true,
    },
    disableVerificationEmail: true,
  })
  return { customer, password }
}

async function seedOrder(payload: Payload, customer: Customer, data: Partial<Order>) {
  return payload.create({
    collection: 'orders',
    data: { customer: customer.id, locale: 'en', status: 'awaiting_payment', snapshot, ...data },
    ...system,
  })
}

const payment = (
  status: 'open' | 'paid' | 'expired',
  amount = 65450,
  kind: 'full' | 'deposit' = 'full',
) => ({
  kind,
  status,
  amount,
  refunded: 0,
  checkoutSessionId: `cs_test_${randomUUID()}`,
  checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test_example',
  expiresAt: new Date(Date.now() + (status === 'expired' ? -1 : 1) * 3_600_000).toISOString(),
})

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/en/login')
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/en\/account$/)
}

test.describe('Account orders', () => {
  test.describe.configure({ mode: 'serial' })
  let payload: Payload
  const customers: number[] = []

  test.beforeAll(async () => {
    payload = await getLocalTestPayload()
  })

  test.afterAll(async () => {
    if (customers.length) {
      await payload.delete({ collection: 'orders', where: { customer: { in: customers } } })
      await payload.delete({ collection: 'customers', where: { id: { in: customers } } })
    }
    await payload.destroy()
  })

  test('the CMS groups agreed prices and saves a payment entered in euros', async ({
    page,
    baseURL,
  }) => {
    const { customer } = await seedCustomer(payload)
    customers.push(customer.id)
    const order = await seedOrder(payload, customer, {})
    const admin = await seedTestUser(payload)
    try {
      await page.setViewportSize({ width: 390, height: 844 })
      await login({ page, user: admin, serverURL: baseURL })
      await page.goto(`/admin/collections/orders/${order.id}`)
      const agreedTotal = page.locator('#field-snapshot__total')
      await expect(agreedTotal).toBeHidden()
      await page
        .locator('.collapsible__toggle-wrap')
        .filter({ has: page.getByText('What the customer ordered', { exact: true }) })
        .locator('button.collapsible__toggle')
        .click()
      await expect(agreedTotal).toHaveValue('654,50')
      await expect(agreedTotal).toBeDisabled()
      await page.getByRole('button', { name: /Add Payment/i }).click()
      await page.locator('#field-manualPayments__0__amount').fill('100,50')
      const updated = page.waitForResponse(
        (res) =>
          res.request().method() === 'PATCH' &&
          new URL(res.url()).pathname === `/api/orders/${order.id}`,
      )
      await page.getByRole('button', { name: 'Save', exact: true }).click()
      const response = await updated
      expect(response.status()).toBe(200)
      expect((await response.json()).doc).toMatchObject({
        amountPaid: 10050,
        balanceDue: 55400,
        snapshot: { total: 65450 },
      })
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true)
    } finally {
      await payload.delete({ collection: 'users', id: admin.id })
    }
  })

  test('lists paid and open orders, hides expired ones, and keeps other customers out', async ({
    page,
  }) => {
    const { customer, password } = await seedCustomer(payload)
    const { customer: other } = await seedCustomer(payload)
    customers.push(customer.id, other.id)
    const paid = await seedOrder(payload, customer, { payments: [payment('paid')] })
    const open = await seedOrder(payload, customer, { payments: [payment('open')] })
    const expired = await seedOrder(payload, customer, {
      payments: [payment('expired')],
      status: 'cancelled',
    })
    const foreign = await seedOrder(payload, other, { payments: [payment('paid')] })

    await signIn(page, customer.email, password)
    await page.getByRole('link', { name: 'Orders' }).click()
    await expect(page).toHaveURL(/\/en\/account\/orders$/)
    await expect(page.getByRole('link', { name: 'Orders' })).toHaveAttribute('aria-current', 'page')
    await expect(page.getByText(paid.number!)).toBeVisible()
    await expect(page.getByText(open.number!)).toBeVisible()
    await expect(page.getByText(expired.number!)).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Continue payment' })).toHaveAttribute(
      'href',
      'https://checkout.stripe.com/c/pay/cs_test_example',
    )

    await page.getByRole('link', { name: `View order ${paid.number}` }).click()
    await expect(page.getByRole('heading', { name: `Order ${paid.number}` })).toBeVisible()
    await expect(page.getByText('€654.50').first()).toBeVisible()

    const response = await page.goto(`/en/account/orders/${foreign.id}`)
    expect(response?.status()).toBe(404)
  })

  test('the return page waits for Stripe to confirm the payment', async ({ page }) => {
    const { customer, password } = await seedCustomer(payload)
    customers.push(customer.id)
    const order = await seedOrder(payload, customer, { payments: [payment('open')] })
    await signIn(page, customer.email, password)
    await page.goto(`/en/account/orders/${order.id}?checkout=return`)
    await expect(page.getByText("We're confirming your payment with Stripe")).toBeVisible()

    const current = await payload.findByID({ collection: 'orders', id: order.id, depth: 0 })
    await payload.update({
      collection: 'orders',
      id: order.id,
      data: { payments: current.payments!.map((entry) => ({ ...entry, status: 'paid' as const })) },
      ...system,
    })
    await expect(page.getByText('Payment received')).toBeVisible({ timeout: 15_000 })
  })

  test('shows the order answers, with hosting as an after-launch cost', async ({ page }) => {
    const { customer, password } = await seedCustomer(payload)
    customers.push(customer.id)
    const order = await seedOrder(payload, customer, {
      snapshot: {
        ...snapshot,
        answers: [
          {
            questionId: 'design',
            question: 'Design',
            answerId: 'custom',
            answer: 'Custom design',
            price: 90000,
            days: 5,
          },
          {
            questionId: 'hosting',
            question: 'Domain and hosting',
            answerId: 'yearly',
            answer: 'Set it up for me, pay hosting yearly',
            price: 0,
            days: 0,
            recurringPrice: 15000,
            recurringInterval: 'year',
          },
        ],
      },
      payments: [payment('paid')],
    })
    await signIn(page, customer.email, password)
    await page.goto(`/en/account/orders/${order.id}`)
    // The one-off answer is an order line between the base and the extras.
    const items = page.locator('[data-order-items]')
    await expect(items.locator('dt')).toHaveText([
      'Simple website',
      '+ Custom design',
      '+ CMS',
      /VAT/,
    ])
    const answers = page.locator('[data-order-answers]')
    await expect(answers).toContainText('Your answers')
    await expect(answers).toContainText('Design')
    await expect(answers).toContainText('Custom design')
    const later = page.locator('[data-order-recurring]')
    await expect(later).toContainText('Set it up for me, pay hosting yearly')
    await expect(later).toContainText('€150 / year')
  })

  test('shows the requested balance under Open payments until it is paid', async ({ page }) => {
    const { customer, password } = await seedCustomer(payload)
    customers.push(customer.id)
    const order = await seedOrder(payload, customer, {
      snapshot: { ...snapshot, depositPercent: 30, depositNet: 16500 },
      payments: [payment('paid', 19635, 'deposit')],
    })
    await signIn(page, customer.email, password)
    await page.goto(`/en/account/orders/${order.id}`)
    await expect(page.getByText('Deposit paid').first()).toBeVisible()
    await expect(page.getByRole('button', { name: /Pay remaining/ })).toHaveCount(0)
    await page.goto('/en/account/payments')
    const openPayments = page.getByRole('region', { name: 'Open payments' })
    const balance = openPayments.getByRole('link', { name: /View order payment.*Website/ })
    await expect(balance).toHaveCount(0)

    await payload.update({
      collection: 'orders',
      id: order.id,
      data: { status: 'delivered', balanceRequested: true },
    })
    await page.reload()
    await expect(balance).toBeVisible()
    await expect(openPayments.getByText('€458.15')).toBeVisible()
    await balance.click()
    await expect(page.getByRole('button', { name: 'Pay remaining €458.15' })).toBeVisible()

    await payload.update({
      collection: 'orders',
      id: order.id,
      data: {
        manualPayments: [
          { amount: 45815, date: new Date().toISOString(), method: 'bank_transfer' },
        ],
      },
    })
    await page.goto('/en/account/payments')
    await expect(balance).toHaveCount(0)
  })

  test('shows the deposit in payment history and filters it by its Berlin payment date', async ({
    page,
  }) => {
    const { customer, password } = await seedCustomer(payload)
    const other = await seedCustomer(payload)
    customers.push(customer.id, other.customer.id)
    const deposit = { ...payment('paid', 19635, 'deposit'), paidAt: '2025-12-31T23:30:00.000Z' }
    const order = await seedOrder(payload, customer, {
      snapshot: {
        ...snapshot,
        serviceTitle: 'Online shop',
        serviceSlug: 'online-shop',
        depositPercent: 30,
      },
      payments: [deposit, payment('expired', 45815)],
    })
    await seedOrder(payload, customer, {
      balanceRequested: true,
      manualPayments: [
        { amount: 10000, method: 'bank_transfer', date: '2025-06-15T12:00:00.000Z' },
      ],
    })
    await seedOrder(payload, other.customer, {
      snapshot: { ...snapshot, serviceTitle: 'Another customer’s order' },
      payments: [{ ...deposit, checkoutSessionId: `cs_test_${randomUUID()}` }],
    })

    await signIn(page, customer.email, password)
    await page.goto('/en/account/payments')
    const history = page.getByRole('region', { name: 'Payment history' })
    const depositLink = history.getByRole('link', { name: /Deposit · Online shop/ })
    await expect(depositLink).toHaveAttribute('href', `/en/account/orders/${order.id}`)
    const depositRow = history.getByRole('listitem').filter({
      has: page.getByRole('link', { name: /Deposit · Online shop/ }),
    })
    await expect(depositRow).toContainText('€196.35')
    await expect(depositRow).toContainText('Jan 1, 2026')
    await expect(history.getByRole('listitem')).toHaveCount(2)
    await expect(history.getByText('Another customer’s order')).toHaveCount(0)

    await history.getByLabel('Year', { exact: true }).selectOption('2026')
    await history.getByLabel('Month', { exact: true }).selectOption({ label: 'January' })
    await history.getByRole('button', { name: 'Apply filters' }).click()
    await expect(depositLink).toBeVisible()
    await expect(history.getByRole('listitem')).toHaveCount(1)
    const historyToggle = history.locator('summary')
    await historyToggle.click()
    await expect(depositLink).toBeHidden()
    await expect(history.getByLabel('Month', { exact: true })).toBeHidden()
    await historyToggle.press('Enter')
    await expect(depositLink).toBeVisible()
    await expect(history.getByLabel('Month', { exact: true })).toHaveValue('1')
    await expect(page.getByRole('region', { name: 'Open payments' })).toContainText(
      'Remaining balance · Website',
    )

    await history.getByLabel('Month', { exact: true }).selectOption({ label: 'February' })
    await history.getByRole('button', { name: 'Apply filters' }).click()
    await expect(history.getByText('No payments match this period.')).toBeVisible()
    await history.getByRole('link', { name: 'Clear filters' }).click()
    await expect(history.getByRole('listitem')).toHaveCount(2)
  })

  test('after a balance payment the return page still waits for Stripe', async ({ page }) => {
    const { customer, password } = await seedCustomer(payload)
    customers.push(customer.id)
    const order = await seedOrder(payload, customer, {
      snapshot: { ...snapshot, depositPercent: 30, depositNet: 16500 },
      payments: [payment('paid', 19635, 'deposit')],
    })
    await payload.update({ collection: 'orders', id: order.id, data: { balanceRequested: true } })
    const deposit = await payload.findByID({ collection: 'orders', id: order.id, depth: 0 })
    await payload.update({
      collection: 'orders',
      id: order.id,
      data: {
        payments: [...deposit.payments!, { ...payment('open', 45815), kind: 'balance' as const }],
      },
      ...system,
    })
    await signIn(page, customer.email, password)
    await page.goto(`/en/account/orders/${order.id}?checkout=return`)
    await expect(page.getByText("We're confirming your payment with Stripe")).toBeVisible()
    await expect(page.getByText('Payment received')).toHaveCount(0)

    const open = await payload.findByID({ collection: 'orders', id: order.id, depth: 0 })
    await payload.update({
      collection: 'orders',
      id: order.id,
      data: {
        payments: open.payments!.map((entry) =>
          entry.kind === 'balance' ? { ...entry, status: 'paid' as const } : entry,
        ),
      },
      ...system,
    })
    await expect(page.getByText('Payment received')).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole('button', { name: /Pay remaining/ })).toHaveCount(0)
  })
})
