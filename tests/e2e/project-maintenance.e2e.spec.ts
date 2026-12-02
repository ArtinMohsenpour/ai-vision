import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import Stripe from 'stripe'

import { linkFromMail } from '../helpers/mail'
import { openOrderPage, shopFixture, websiteOrdering } from '../helpers/shop'

test('checkout authorizes €70 CMS maintenance and starts it only once the paid project is delivered', async ({
  page,
  request,
}) => {
  const key = process.env.STRIPE_SECRET_KEY
  test.skip(
    process.env.RHEINO_STRIPE_LISTENER_TEST !== '1' || !key?.startsWith('sk_test_'),
    'Requires a running Stripe sandbox listener',
  )
  test.setTimeout(100_000)
  const stripe = new Stripe(key!)
  const shop = await shopFixture(request)
  const { payload } = shop
  const stamp = randomUUID()
  const password = `Project maintenance ${stamp}!`
  let stripeCustomer: string | null = null
  let stripeSubscription: string | null = null
  const customer = await payload.create({
    collection: 'customers',
    data: {
      email: `project-maintenance-${stamp}@example.test`,
      password,
      firstName: 'Project',
      lastName: 'Tester',
      businessConfirmedAt: new Date().toISOString(),
      _verified: true,
    },
    disableVerificationEmail: true,
  })
  try {
    await shop.settings({ vatRate: '0', orderingEnabled: true })
    const fixture = websiteOrdering()
    const service = await shop.createService({
      ...fixture,
      maintenancePrice: 5000,
      maintenancePlusPrice: 20000,
      extras: fixture.extras?.map((extra, index) => ({
        ...extra,
        maintenanceSurcharge: index ? 1000 : 2000,
      })),
    })
    await page.goto('/en/login')
    await page.getByLabel('Email address').fill(customer.email)
    await page.getByLabel('Password', { exact: true }).fill(password)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page).toHaveURL(/\/en\/account$/)
    await openOrderPage(
      page,
      `/en/services/${service.slug}/order?extras=${service.ordering!.extras![0].id}&maintenance=basic`,
    )
    await page.getByRole('checkbox', { name: /I order as a business/ }).check()
    await page.getByRole('checkbox', { name: /Start automatic maintenance at €70/ }).check()
    await page.getByRole('button', { name: 'Continue to payment' }).click()
    await page.waitForURL(/^https:\/\/checkout\.stripe\.com\//, { timeout: 30_000 })

    const orders = () =>
      payload.find({ collection: 'orders', where: { customer: { equals: customer.id } }, depth: 0 })
    const [order] = (await orders()).docs
    expect(order.maintenanceBilling?.status).toBe('authorized')
    expect(order.snapshot.maintenanceBasicOffer).toBe(7000)
    const checkout = await stripe.checkout.sessions.retrieve(order.payments![0].checkoutSessionId!)
    stripeCustomer = checkout.customer as string
    expect(checkout.amount_total).toBe(55000)

    page.setDefaultTimeout(12_000)
    const form = page.frameLocator('iframe').first()
    await form.getByRole('button', { name: 'Card', exact: true }).click()
    await form.getByRole('textbox', { name: /card number/i }).fill('4242424242424242')
    await form.getByRole('textbox', { name: /expiration/i }).fill('1234')
    await form.getByRole('textbox', { name: /security code/i }).fill('123')
    await form.getByRole('textbox', { name: 'Full name' }).fill('Project Tester')
    await form.getByRole('combobox', { name: 'Country or region' }).selectOption('DE')
    const address = form.getByRole('combobox', { name: 'Address', exact: true })
    await address.fill('Testweg 1')
    const manual = form.getByText(/enter address manually/i)
    if (await manual.isVisible().catch(() => false)) await manual.click()
    else await address.press('Tab')
    await form.getByRole('textbox', { name: 'Postal code' }).fill('50667')
    await form.getByRole('textbox', { name: 'City' }).fill('Köln')
    await form.getByTestId('payment-form-submit-button').click()
    const orderPath = `/en/account/orders/${order.id}`
    await expect(page).toHaveURL(new RegExp(`${orderPath}\\?checkout=return`), { timeout: 30_000 })
    await expect(page.getByText('Payment received. Thank you!', { exact: true })).toBeVisible({
      timeout: 20_000,
    })
    await expect
      .poll(() => linkFromMail(customer.email, orderPath), { timeout: 15_000 })
      .toContain(orderPath)
    await expect
      .poll(
        async () => {
          const events = await stripe.events.list({ type: 'checkout.session.completed', limit: 15 })
          const event = events.data.find(
            (entry) => (entry.data.object as Stripe.Checkout.Session).id === checkout.id,
          )
          return event
            ? (
                await payload.count({
                  collection: 'stripe-events',
                  where: { eventId: { equals: event.id } },
                })
              ).totalDocs
            : 0
        },
        { timeout: 15_000 },
      )
      .toBe(1)
    expect((await orders()).docs[0].maintenanceBilling?.subscriptionId).toBeFalsy()
    expect((await orders()).docs[0].status).toBe('new')

    const delivered = await request.patch(`/api/orders/${order.id}`, {
      headers: shop.headers,
      data: { status: 'delivered' },
    })
    expect(delivered.ok()).toBe(true)
    await expect
      .poll(
        async () => {
          stripeSubscription = (await orders()).docs[0].maintenanceBilling?.subscriptionId ?? null
          return stripeSubscription
        },
        { timeout: 20_000 },
      )
      .toMatch(/^sub_/)
    const subscription = await stripe.subscriptions.retrieve(stripeSubscription!)
    expect(subscription.items.data[0].price.unit_amount).toBe(7000)
    expect(subscription.status).toBe('active')
    await page.getByRole('link', { name: 'My Projects' }).click()
    await expect(page).toHaveURL(/\/account\/projects$/)
    await expect(page.getByRole('region', { name: 'Maintenance', exact: true })).toContainText(
      '€70 per month',
    )

    const later = await payload.create({
      collection: 'orders',
      context: { shopSystem: true },
      data: {
        customer: customer.id,
        locale: 'en',
        status: 'delivered',
        manualPayments: [
          { amount: 55000, date: new Date().toISOString(), method: 'bank_transfer' },
        ],
        snapshot: {
          serviceId: service.id,
          serviceSlug: service.slug,
          serviceTitle: 'Previously ordered website',
          baseName: 'Website',
          basePrice: 20000,
          vatRate: 0,
          total: 55000,
          extras: [{ extraId: service.ordering!.extras![0].id, title: 'CMS', price: 35000 }],
        },
      },
    })
    await page.reload()
    const project = page
      .locator('article')
      .filter({ has: page.getByRole('heading', { name: 'Previously ordered website' }) })
    await expect(project.getByText('€70 per month')).toBeVisible()
    await expect(project.getByText('€200 per month')).toBeVisible()
    expect(later.maintenanceBilling?.subscriptionId).toBeFalsy()
    const basic = project
      .locator('article')
      .filter({ has: page.getByRole('heading', { name: 'Maintenance', exact: true }) })
    await basic.getByText('Choose this package').click()
    await basic.getByRole('checkbox').check()
    await basic.getByRole('button', { name: 'Continue to Stripe' }).click()
    await page.waitForURL(/^https:\/\/checkout\.stripe\.com\//)
    const pending = await payload.findByID({ collection: 'orders', id: later.id, depth: 0 })
    expect(pending.maintenanceBilling?.monthlyNet).toBe(7000)
    const lateCheckout = await stripe.checkout.sessions.retrieve(
      pending.maintenanceBilling!.sessionId!,
    )
    expect(lateCheckout.metadata?.maintenanceOrder).toBe(String(later.id))
    await stripe.checkout.sessions.expire(lateCheckout.id)
  } finally {
    if (stripeSubscription) await stripe.subscriptions.cancel(stripeSubscription)
    if (stripeCustomer) await stripe.customers.del(stripeCustomer)
    const { docs } = await payload.find({
      collection: 'orders',
      where: { customer: { equals: customer.id } },
    })
    for (const order of docs) {
      await payload.update({
        collection: 'orders',
        id: order.id,
        context: { shopSystem: true },
        data: { maintenanceBilling: { status: 'canceled' } },
      })
      await payload.delete({ collection: 'orders', id: order.id })
    }
    await payload.delete({ collection: 'customers', id: customer.id })
    await shop.cleanup()
  }
})
