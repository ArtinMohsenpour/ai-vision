import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import Stripe from 'stripe'

import { linkFromMail } from '../helpers/mail'
import { login } from '../helpers/login'
import { getLocalTestPayload, seedTestUser } from '../helpers/seedUser'

for (const flow of ['project', 'assigned', 'catalog'] as const) {
  test(`activates ${flow} maintenance, synchronizes a paid invoice and schedules cancellation`, async ({
    page,
    request,
    browser,
    baseURL,
  }) => {
    const key = process.env.STRIPE_SECRET_KEY
    const secret = process.env.STRIPE_WEBHOOK_SECRET
    test.skip(
      !key?.startsWith('sk_test_') || !secret,
      'Requires a Stripe sandbox key and webhook secret',
    )
    test.setTimeout(120_000)
    const stripe = new Stripe(key!)
    const payload = await getLocalTestPayload()
    const stamp = randomUUID()
    const password = `Maintenance test ${stamp}!`
    let testPlanId: number | undefined
    let quoteId: number | undefined
    let stripeSessionId: string | null = null
    let stripeCustomerId: string | null = null
    let stripeSubscriptionId: string | null = null
    const customer = await payload.create({
      collection: 'customers',
      data: {
        email: `maintenance-${stamp}@example.test`,
        password,
        firstName: 'Maintenance',
        lastName: 'Tester',
        businessConfirmedAt: new Date().toISOString(),
        _verified: true,
      },
      disableVerificationEmail: true,
    })
    try {
      const order =
        flow === 'project'
          ? await payload.create({
              collection: 'orders',
              overrideAccess: true,
              context: { shopSystem: true },
              data: {
                customer: customer.id,
                locale: 'en',
                status: 'delivered',
                manualPayments: [
                  { amount: 10000, date: new Date().toISOString(), method: 'bank_transfer' },
                ],
                snapshot: {
                  serviceTitle: 'Maintenance test project',
                  serviceSlug: 'websites',
                  baseName: 'Website',
                  basePrice: 10000,
                  subtotal: 10000,
                  vatRate: 0,
                  total: 10000,
                  maintenancePlan: 'basic',
                  maintenanceMonthly: 5000,
                },
              },
            })
          : null
      let assignedId: number | undefined

      const planTitle = flow === 'project' ? 'Maintenance' : `Standalone ${flow} maintenance`
      if (flow !== 'project') {
        const plan = await payload.create({
          collection: 'maintenance-plans',
          locale: 'en',
          data: { title: planTitle, monthlyNet: 5000, availableOnline: flow === 'catalog' },
        })
        testPlanId = plan.id
        if (flow === 'assigned') {
          const assignment = await payload.create({
            collection: 'maintenance-enrollments',
            locale: 'en',
            data: { customer: customer.id, plan: plan.id, offerStatus: 'sent' },
          })
          expect(assignment.title).toBe(planTitle)
          expect(assignment.monthlyNet).toBe(5000)
          expect([0, 19]).toContain(assignment.vatRate)
          const owned = await payload.find({
            collection: 'maintenance-enrollments',
            user: { ...customer, collection: 'customers' },
            overrideAccess: false,
          })
          expect(owned.docs.map(({ id }) => id)).toContain(assignment.id)
          assignedId = assignment.id
        }
      }
      await page.goto('/en/login')
      await page.getByLabel('Email address').fill(customer.email)
      await page.getByLabel('Password', { exact: true }).fill(password)
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      await expect(page).toHaveURL(/\/en\/account$/)
      await page.goto('/en/account/projects')
      await expect(page).toHaveTitle(/^My Projects/)
      await page.goto('/account/projects')
      await expect(page).toHaveTitle(/^Meine Projekte/)
      await page.goto('/en/account/payments')
      if (order) await page.getByRole('link', { name: 'Manage maintenance' }).click()
      const plan = page.getByRole('region', { name: planTitle, exact: true })
      const checkoutCard =
        flow === 'catalog'
          ? page.locator('article').filter({ has: page.getByRole('heading', { name: planTitle }) })
          : plan
      if (!order) {
        await expect(page.getByRole('region', { name: 'Open payments' })).toBeVisible()
        await expect(page.getByRole('region', { name: 'Payment history' })).toBeVisible()
      }
      await expect(checkoutCard).toContainText(/per month/)
      if (flow === 'catalog') {
        await checkoutCard.getByText('Choose this package').click()
      }
      const consent = checkoutCard.getByRole('checkbox')
      await expect(consent).not.toBeChecked()
      await consent.check()
      await checkoutCard
        .getByRole('button', {
          name: flow === 'catalog' ? 'Start subscription' : 'Continue to Stripe',
        })
        .click()
      await page.waitForURL(/^https:\/\/checkout\.stripe\.com\//, { timeout: 30_000 })

      const opened = order
        ? await payload.findByID({ collection: 'orders', id: order.id })
        : (
            await payload.find({
              collection: 'maintenance-enrollments',
              where: { customer: { equals: customer.id } },
              limit: 1,
            })
          ).docs[0]
      if (assignedId) expect(opened.id).toBe(assignedId)
      if (!order) {
        expect(
          (
            await payload.count({
              collection: 'orders',
              where: { customer: { equals: customer.id } },
            })
          ).totalDocs,
        ).toBe(0)
        expect(
          (
            await payload.count({
              collection: 'quote-requests',
              where: { customer: { equals: customer.id } },
            })
          ).totalDocs,
        ).toBe(0)
      }
      const sessionId = opened.maintenanceBilling?.sessionId
      expect(opened.maintenanceBilling?.status).toBe('checkout')
      expect(opened.maintenanceBilling?.consentedAt).toBeTruthy()
      expect(sessionId).toBeTruthy()
      stripeSessionId = sessionId!
      const checkout = await stripe.checkout.sessions.retrieve(stripeSessionId)
      expect(checkout.mode).toBe('subscription')
      stripeCustomerId = checkout.customer as string
      page.setDefaultTimeout(10_000)
      const form = page.frameLocator('iframe').first()
      const fillPayment = async (card: string) => {
        await form.getByRole('button', { name: 'Card', exact: true }).click({ timeout: 15_000 })
        await form.getByRole('textbox', { name: /card number/i }).fill(card, { timeout: 15_000 })
        await form.getByRole('textbox', { name: /expiration/i }).fill('1234')
        await form.getByRole('textbox', { name: /security code/i }).fill('123')
        const name = form.getByRole('textbox', { name: 'Full name' })
        const savedBilling = form.getByRole('heading', { name: 'Maintenance Tester' })
        await expect(name.or(savedBilling)).toBeVisible()
        if (await savedBilling.isVisible()) return
        await name.fill('Maintenance Tester')
        await form.getByRole('combobox', { name: 'Country or region' }).selectOption('DE')
        const address = form.getByRole('combobox', { name: /^Address( line 1)?$/ })
        await address.fill('Testweg 1')
        const manual = form.getByText(/enter address manually/i)
        if (await manual.isVisible().catch(() => false)) await manual.click()
        else await address.press('Tab')
        await form.getByRole('textbox', { name: 'Postal code' }).fill('50667')
        await form.getByRole('textbox', { name: 'City' }).fill('Köln')
      }
      if (flow === 'catalog') {
        await fillPayment('4000000000000002')
        await form.getByRole('button', { name: /^Subscribe/ }).click()
        await expect(form.getByText(/card.*declined/i).first()).toBeVisible({ timeout: 15_000 })
        expect((await stripe.checkout.sessions.retrieve(stripeSessionId)).status).toBe('open')
        await page.goto('/en/account/payments')
        await plan.getByRole('checkbox').check()
        await plan.getByRole('button', { name: 'Continue to Stripe' }).click()
        await expect(page).toHaveURL(checkout.url!)
      }
      await fillPayment('4242424242424242')
      await form.getByRole('button', { name: /^Subscribe/ }).click()
      await expect(page).toHaveURL(/\/account\/(orders\/\d+|payments)\?maintenance=return/, {
        timeout: 35_000,
      })
      const completed = await stripe.checkout.sessions.retrieve(sessionId!)
      expect(completed.status).toBe('complete')
      stripeSubscriptionId = completed.subscription as string
      const subscription = await stripe.subscriptions.retrieve(stripeSubscriptionId, {
        expand: ['latest_invoice'],
      })
      expect(subscription.status).toBe('active')
      await expect(plan).toContainText('Latest invoice paid', { timeout: 15_000 })
      const send = async (type: string, object: unknown) => {
        const body = JSON.stringify({
          id: `evt_maintenance_${stamp}_${type}`,
          type,
          livemode: false,
          data: { object },
        })
        const signature = Stripe.webhooks.generateTestHeaderString({
          payload: body,
          secret: secret!,
        })
        const result = await request.post('/api/stripe/webhook', {
          data: body,
          headers: { 'content-type': 'application/json', 'stripe-signature': signature },
        })
        expect(result.status()).toBe(200)
      }
      await send('invoice.paid', subscription.latest_invoice)
      await send('checkout.session.completed', completed)
      await page.goto('/en/account/payments')
      await expect(plan).toContainText('Latest invoice paid')
      await expect(
        page.getByRole('region', { name: 'Payment history' }).getByText(/Maintenance invoice/),
      ).toBeVisible()
      if (order) await page.getByRole('link', { name: 'Manage maintenance' }).click()
      let replacementId: number | undefined
      if (flow === 'assigned') {
        const quote = await payload.create({
          collection: 'quote-requests',
          depth: 0,
          data: {
            customer: customer.id,
            locale: 'en',
            serviceTitle: 'Website',
            serviceSlug: 'websites',
            status: 'answered',
            projectStatus: 'quote_only',
            description: 'Please update monthly website maintenance for a recurring 75 euros.',
          },
        })
        quoteId = quote.id
        const replacement = await payload.create({
          collection: 'maintenance-enrollments',
          locale: 'en',
          depth: 0,
          data: {
            customer: customer.id,
            quoteRequest: quote.id,
            replacesSubscription: assignedId,
            title: 'Replacement maintenance',
            monthlyNet: 7500,
            offerStatus: 'draft',
          },
        })
        replacementId = replacement.id
        await page.reload()
        await expect(page.getByText('Replacement maintenance', { exact: true })).toHaveCount(0)
        await payload.update({
          collection: 'maintenance-enrollments',
          id: replacement.id,
          data: { offerStatus: 'sent' },
        })
        await page.reload()
        const open = page.getByRole('region', { name: 'Open payments' })
        await expect(open.getByRole('link', { name: 'Replacement maintenance' })).toBeVisible()
        const waiting = page.getByRole('region', { name: 'Replacement maintenance', exact: true })
        await expect(waiting).toContainText('Waiting for previous plan to end')
        await expect(waiting.getByRole('button', { name: 'Continue to Stripe' })).toHaveCount(0)
      }
      if (order) {
        const admin = await seedTestUser(payload)
        const cms = await browser.newPage({ baseURL })
        try {
          await login({ page: cms, user: admin, serverURL: baseURL })
          await cms.goto(`/admin/collections/orders/${order.id}`)
          const orderUrl = cms.url()
          await cms.getByRole('button', { name: 'Prepare replacement offer' }).click()
          await expect(cms).toHaveURL(/\/admin\/collections\/maintenance-enrollments\/\d+$/)
          await expect(cms.locator('#field-replacesProject')).toContainText(
            'Maintenance test project · Maintenance Tester',
          )
          await expect(cms.locator('#field-monthlyNet')).toHaveValue('50')
          replacementId = Number(cms.url().split('/').at(-1))
          await cms.locator('#field-title').fill('Replacement maintenance')
          await cms.locator('#field-description').fill('Includes monthly CMS and backup reviews.')
          await cms.locator('#field-monthlyNet').fill('75')
          await cms.locator('#field-offerStatus .rs__control').click()
          await cms.locator('.rs__option', { hasText: 'Send to customer' }).click()
          const saving = cms.waitForResponse(
            (response) =>
              response.request().method() === 'PATCH' &&
              new URL(response.url()).pathname === `/api/maintenance-enrollments/${replacementId}`,
          )
          await cms.getByRole('button', { name: 'Save', exact: true }).click()
          expect((await saving).status()).toBe(200)
          expect((await page.goto('/en/account/payments'))?.status()).toBe(200)
          const openPayments = page.getByRole('region', { name: 'Open payments' })
          await expect(
            openPayments.getByRole('link', { name: 'Replacement maintenance' }),
          ).toBeVisible()
          const offer = page.getByRole('region', { name: 'Replacement maintenance', exact: true })
          await expect(offer).toContainText('Includes monthly CMS and backup reviews.')
          await expect(offer).toContainText('Waiting for previous plan to end')
          await page.getByRole('link', { name: 'Manage maintenance' }).click()
          await cms.goto(orderUrl)
          await cms.getByRole('button', { name: 'Schedule cancellation' }).click()
          await expect(
            cms
              .getByRole('status')
              .filter({ hasText: 'Maintenance and monthly billing will end on' }),
          ).toBeVisible()
          await cms.getByRole('button', { name: 'Confirm cancellation' }).click()
          await expect(cms.getByText(/Cancellation scheduled for/)).toBeVisible()
        } finally {
          await cms.close()
          await payload.delete({ collection: 'users', id: admin.id })
        }
        await page.reload()
      } else {
        await plan.getByText('Cancel maintenance', { exact: true }).click()
        await expect(plan.getByText(/If you cancel now, your subscription ends on/)).toBeVisible()
        await plan.getByRole('button', { name: 'Confirm cancellation' }).click()
      }
      await expect(plan).toContainText('Cancellation scheduled')
      const scheduled = await stripe.subscriptions.retrieve(stripeSubscriptionId)
      expect(scheduled.cancel_at).not.toBeNull()
      await plan.getByRole('button', { name: 'Payment methods and invoices' }).click()
      await page.waitForURL(/^https:\/\/billing\.stripe\.com\//)
      const ended = await stripe.subscriptions.cancel(stripeSubscriptionId)
      stripeSubscriptionId = null
      await send('customer.subscription.deleted', ended)
      if (replacementId) {
        await page.goto('/en/account/payments')
        const replacement = page.getByRole('region', {
          name: 'Replacement maintenance',
          exact: true,
        })
        await expect(replacement).toContainText('Ready to activate')
        await replacement.getByRole('checkbox').check()
        await replacement.getByRole('button', { name: 'Continue to Stripe' }).click()
        await page.waitForURL(/^https:\/\/checkout\.stripe\.com\//)
        const record = await payload.findByID({
          collection: 'maintenance-enrollments',
          id: replacementId,
          depth: 0,
        })
        const checkout = await stripe.checkout.sessions.retrieve(
          record.maintenanceBilling!.sessionId!,
          { expand: ['line_items'] },
        )
        stripeSessionId = checkout.id
        expect(checkout.line_items?.data[0].price?.unit_amount).toBe(7500)
        await fillPayment('4242424242424242')
        await form.getByRole('button', { name: /^Subscribe/ }).click()
        await expect(page).toHaveURL(/\/account\/payments\?maintenance=return/, {
          timeout: 35_000,
        })
        const completedReplacement = await stripe.checkout.sessions.retrieve(checkout.id)
        stripeSubscriptionId = completedReplacement.subscription as string
        expect(completedReplacement.status).toBe('complete')
        await expect(replacement).toContainText('Latest invoice paid', { timeout: 15_000 })
      }
    } finally {
      if (stripeSubscriptionId) await stripe.subscriptions.cancel(stripeSubscriptionId)
      if (stripeSessionId) {
        const checkout = await stripe.checkout.sessions.retrieve(stripeSessionId)
        if (checkout.status === 'open') await stripe.checkout.sessions.expire(stripeSessionId)
      }
      if (stripeCustomerId) await stripe.customers.del(stripeCustomerId)
      await payload.delete({ collection: 'stripe-events', where: { eventId: { contains: stamp } } })
      const { docs: orders } = await payload.find({
        collection: 'orders',
        where: { customer: { equals: customer.id } },
      })
      for (const order of orders) {
        await payload.update({
          collection: 'orders',
          id: order.id,
          context: { shopSystem: true },
          data: { maintenanceBilling: { status: 'canceled' } },
        })
        await payload.delete({ collection: 'orders', id: order.id })
      }
      const { docs: enrollments } = await payload.find({
        collection: 'maintenance-enrollments',
        where: { customer: { equals: customer.id } },
      })
      for (const enrollment of enrollments) {
        await payload.update({
          collection: 'maintenance-enrollments',
          id: enrollment.id,
          context: { maintenanceSystem: true },
          data: { maintenanceBilling: { status: 'canceled' } },
        })
        await payload.delete({ collection: 'maintenance-enrollments', id: enrollment.id })
      }
      if (testPlanId) await payload.delete({ collection: 'maintenance-plans', id: testPlanId })
      if (quoteId) await payload.delete({ collection: 'quote-requests', id: quoteId })
      await payload.delete({ collection: 'customers', id: customer.id })
      await payload.destroy()
    }
  })
}

test('assigns custom maintenance directly from the customer CMS record', async ({
  page,
  baseURL,
}) => {
  const payload = await getLocalTestPayload()
  const admin = await seedTestUser(payload)
  const stamp = randomUUID()
  const password = `Maintenance assignment test ${stamp}!`
  const customer = await payload.create({
    collection: 'customers',
    data: {
      email: `maintenance-assignment-${stamp}@example.test`,
      password,
      firstName: 'Assigned',
      lastName: 'Tester',
      businessConfirmedAt: new Date().toISOString(),
      _verified: true,
    },
    disableVerificationEmail: true,
  })
  try {
    await login({ page, user: admin, serverURL: baseURL })
    await page.goto(`/admin/collections/customers/${customer.id}`)
    // Maintenance and bills sit in the customer's Billing tab.
    await page.getByRole('button', { name: 'Billing', exact: true }).click()
    await expect(page.locator('#field-directBills')).toBeVisible()
    await page.locator('#field-maintenanceSubscriptions .doc-drawer__toggler').first().click()
    const drawer = page.locator('.doc-drawer').last()
    await drawer.locator('#field-title').fill('Maintenance for existing website')
    await drawer.locator('#field-monthlyNet').fill('75')
    const created = page.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        new URL(res.url()).pathname === '/api/maintenance-enrollments',
    )
    await drawer.getByRole('button', { name: 'Save', exact: true }).click()
    const response = await created
    expect(response.status()).toBe(201)
    const { doc } = await response.json()
    expect(doc.customer.id ?? doc.customer).toBe(customer.id)
    expect(doc.monthlyNet).toBe(7500)
    expect(doc.maintenanceBilling?.subscriptionId).toBeFalsy()
    const offerPath = doc.checkoutLocale === 'en' ? '/en/account/payments' : '/account/payments'
    await expect
      .poll(() => linkFromMail(customer.email, offerPath), { timeout: 10_000 })
      .toContain(`#maintenance-offer-${doc.id}`)
    await page.goto(await linkFromMail(customer.email, offerPath))
    await expect(page).toHaveURL(/\/login\?next=/)
    await page.getByLabel(/^(Email address|E-Mail-Adresse)$/).fill(customer.email)
    await page.getByLabel(/^(Password|Passwort)$/).fill(password)
    await page.getByRole('button', { name: /^(Sign in|Anmelden)$/ }).click()
    await expect(page).toHaveURL(new RegExp(`${offerPath}#maintenance-offer-${doc.id}$`))
    const plan = page.getByRole('region', { name: 'Maintenance for existing website', exact: true })
    await expect(plan).toBeVisible()
    await expect(plan.getByRole('checkbox')).not.toBeChecked()
  } finally {
    await payload.delete({
      collection: 'maintenance-enrollments',
      where: { customer: { equals: customer.id } },
    })
    await payload.delete({ collection: 'customers', id: customer.id })
    await payload.delete({ collection: 'users', id: admin.id })
    await payload.destroy()
  }
})
