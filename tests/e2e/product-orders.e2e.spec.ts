import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import Stripe from 'stripe'

import type { Product } from '../../src/payload-types.js'
import { openOrderPage, shopFixture } from '../helpers/shop'

const stamp = randomUUID().slice(0, 8)
const password = `Product orders ${stamp}!`
const code = `DREI-${stamp}`.toUpperCase()
const slug = `e2e-produkt-${stamp}`
let shop: Awaited<ReturnType<typeof shopFixture>>
let product: Product
const packageId = (name: string) => product.ordering!.packages!.find((entry) => entry.name === name)!.id!

test.beforeAll(async ({ playwright, baseURL }) => {
  const request = await playwright.request.newContext({ baseURL })
  shop = await shopFixture(request)
  await shop.settings({ orderingEnabled: true, vatRate: '0' })
  const response = await request.post('/api/products?locale=de&depth=0', {
    headers: shop.headers,
    data: {
      slug,
      title: `E2E Produkt ${stamp}`,
      summary: 'Ein Produkt für den Test.',
      sortOrder: 990,
      state: 'available',
      ordering: {
        mode: 'order',
        trialMonths: 1,
        needsSetup: true,
        nextSteps: 'Schicken Sie uns Ihre Fotos.',
        packages: [
          { name: 'Klein', billing: 'monthly', price: 1000 },
          { name: 'Groß', billing: 'monthly', price: 2000, highlighted: true },
          { name: 'Einmalig', billing: 'once', price: 9900, days: 5 },
        ],
      },
      _status: 'published',
    },
  })
  expect(response.ok()).toBe(true)
  product = (await response.json()).doc
  await shop.payload.create({
    collection: 'trial-codes',
    data: {
      code,
      months: 3,
      usage: 'single',
      startsAt: new Date().toISOString(),
      endsAt: new Date(Date.now() + 86_400_000).toISOString(),
    },
  })
})

test.afterAll(async () => {
  const { payload } = shop
  const { docs } = await payload.find({
    collection: 'product-subscriptions',
    where: { product: { equals: product.id } },
    depth: 0,
  })
  for (const { id } of docs) {
    await payload.update({
      collection: 'product-subscriptions',
      id,
      data: { maintenanceBilling: { status: 'expired', subscriptionId: null } },
      context: { maintenanceSystem: true },
    })
    await payload.delete({ collection: 'product-subscriptions', id })
  }
  await payload.delete({ collection: 'customers', where: { email: { like: `-${stamp}@example.test` } } })
  await payload.delete({ collection: 'trial-codes', where: { code: { equals: code } } })
  await payload.delete({ collection: 'products', id: product.id })
  await shop.cleanup()
})

async function signedIn(page: Page, label: string) {
  const email = `product-${label}-${stamp}@example.test`
  const customer = await shop.payload.create({
    collection: 'customers',
    disableVerificationEmail: true,
    data: {
      email,
      password,
      firstName: 'Product',
      lastName: 'Tester',
      businessConfirmedAt: new Date().toISOString(),
      _verified: true,
    },
  })
  await page.goto('/login')
  await page.getByLabel('E-Mail-Adresse').fill(email)
  await page.getByLabel('Passwort', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click()
  await expect(page).toHaveURL(/\/account$/)
  return customer
}

test('a visitor chooses a package and is asked to sign in, with the choice kept', async ({ page }) => {
  await page.goto(`/produkte/${slug}`)
  const hero = page.locator('[data-product-hero]')
  await expect(hero.locator('[data-free-trial]')).toContainText('1 Monat kostenlos testen')
  await expect(hero).toContainText(/Ab 10\s€ im Monat/)
  await expect(hero.getByRole('link', { name: 'Online bestellen' })).toHaveAttribute('href', `/produkte/${slug}/order`)
  await page.getByRole('link', { name: 'Kostenlos testen · Klein' }).click()
  await expect(page).toHaveURL(new RegExp(`/produkte/${slug}/order\\?package=${packageId('Klein')}$`))
  await expect(page.getByRole('radio', { name: /Klein/ })).toBeChecked()
  const free = page.locator('[data-free-trial]')
  await expect(free).toContainText('1 Monat kostenlos')
  await expect(free).toContainText('Heute zahlen Sie nichts.')
  const summary = page.locator('#order-summary')
  await expect(summary).toContainText(/Heute zu zahlen\s*0\s€/)
  await expect(summary).toContainText(/Danach pro Monat\s*10\s€/)
  await page.getByRole('radio', { name: /Groß/ }).check()
  await expect(summary).toContainText(/Danach pro Monat\s*20\s€/)
  const signIn = page.locator('[data-sign-in-step]').getByRole('link', { name: 'Anmelden' })
  await expect(signIn).toHaveAttribute('href', new RegExp(encodeURIComponent(packageId('Groß'))))
  // A one-off package has no free month.
  await page.getByRole('radio', { name: /Einmalig/ }).check()
  await expect(summary).toContainText(/Gesamt\s*99\s€/)
  await expect(summary.locator('[data-trial]')).toHaveCount(0)
  await expect(free).toHaveCount(0)
})

test('a code from a link gives three free months, a wrong one says so', async ({ page }) => {
  await openOrderPage(page, `/produkte/${slug}/order?code=${code.toLowerCase()}`)
  const summary = page.locator('#order-summary')
  await expect(summary.locator('[data-trial="3"]')).toBeVisible()
  await expect(summary).toContainText('3 Monate kostenlos')
  await expect(page.locator('[data-free-trial]')).toContainText('3 Monate kostenlos')
  await summary.getByRole('button', { name: 'Entfernen' }).click()
  await expect(summary.locator('[data-trial="1"]')).toBeVisible()
  await summary.getByLabel('Aktionscode').fill('FALSCH')
  await summary.getByRole('button', { name: 'Einlösen' }).click()
  await expect(summary.getByRole('alert')).toHaveText('Diesen Code gibt es nicht oder er gilt hier nicht.')
  await expect(summary.locator('[data-trial="1"]')).toBeVisible()
})

test('fits a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  for (const path of [`/produkte/${slug}`, `/produkte/${slug}/order`, `/en/products/${slug}/order`]) {
    await page.goto(path)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path).toBe(true)
  }
})

test('orders with a real Stripe trial, changes the package and cancels', async ({ page }) => {
  const key = process.env.STRIPE_SECRET_KEY
  test.skip(!key?.startsWith('sk_test_') || !process.env.STRIPE_WEBHOOK_SECRET, 'Requires a Stripe sandbox')
  test.setTimeout(150_000)
  const stripe = new Stripe(key!)
  const customer = await signedIn(page, 'real')
  const record = async () =>
    (
      await shop.payload.find({
        collection: 'product-subscriptions',
        where: { customer: { equals: customer.id } },
        depth: 0,
      })
    ).docs[0]
  let subscriptionId: string | null | undefined
  try {
    await openOrderPage(page, `/produkte/${slug}/order?package=${packageId('Klein')}`)
    await page.getByRole('button', { name: 'Weiter zu Stripe' }).click()
    // The browser asks for the terms first.
    await expect(page).toHaveURL(/\/order\?package=/)
    await page.getByRole('checkbox').check()
    await page.getByRole('button', { name: 'Weiter zu Stripe' }).click()
    await page.waitForURL(/^https:\/\/checkout\.stripe\.com\//, { timeout: 30_000 })
    await expect(page.getByText(/(28|30|31) Tage kostenlos/)).toBeVisible({ timeout: 20_000 })
    await payWithTestCard(page)
    await page.waitForURL(/\/account\/products\?maintenance=return/, { timeout: 45_000 })

    const card = page.getByRole('article', { name: product.title })
    await expect(card).toHaveAttribute('data-product-status', 'setup', { timeout: 30_000 })
    await expect(card).toContainText('Schicken Sie uns Ihre Fotos.')
    const paid = await record()
    subscriptionId = paid.maintenanceBilling?.subscriptionId
    const subscription = await stripe.subscriptions.retrieve(subscriptionId!)
    expect(subscription).toMatchObject({ status: 'trialing', metadata: { productSubscription: String(paid.id) } })

    await card.locator('summary', { hasText: 'Paket ändern' }).click()
    await expect(card.getByRole('radio')).toHaveCount(2)
    await card.getByRole('radio', { name: /Groß/ }).check()
    await card.getByRole('button', { name: 'Paket übernehmen' }).click()
    await expect(card.getByText('Ihr Paket wurde geändert.')).toBeVisible({ timeout: 20_000 })
    expect((await stripe.subscriptions.retrieve(subscriptionId!)).items.data[0].price.unit_amount).toBe(2000)

    await openOrderPage(page, `/produkte/${slug}/order`)
    await page.getByRole('checkbox').check()
    await page.getByRole('button', { name: 'Weiter zu Stripe' }).click()
    await expect(page.getByText('Sie haben dieses Produkt schon.')).toBeVisible({ timeout: 15_000 })
    await page.getByRole('link', { name: 'Zu meinen Produkten' }).click()

    await card.locator('summary', { hasText: 'Kündigen' }).click()
    await card.getByRole('button', { name: 'Kündigung bestätigen' }).click()
    await expect(card).toHaveAttribute('data-product-status', 'ending', { timeout: 20_000 })
    const ended = await stripe.subscriptions.retrieve(subscriptionId!)
    expect(ended.cancel_at).toBe(ended.trial_end)
  } finally {
    if (subscriptionId) await stripe.subscriptions.cancel(subscriptionId)
  }
})

/** Fills Stripe's German payment page with the card that always works. */
async function payWithTestCard(page: Page) {
  let form = page.mainFrame()
  await expect
    .poll(
      async () => {
        for (const frame of page.frames())
          if (await frame.getByRole('textbox', { name: /Vollständiger Name/ }).count().catch(() => 0)) {
            form = frame
            return true
          }
        return false
      },
      { timeout: 20_000 },
    )
    .toBe(true)
  await form
    .getByRole('button', { name: 'Karte', exact: true })
    .or(form.getByRole('radio', { name: 'Karte' }))
    .first()
    .click({ force: true })
  await form.locator('input[autocomplete="cc-number"]').first().pressSequentially('4242424242424242')
  await form.locator('input[autocomplete="cc-exp"]').first().pressSequentially('1234')
  await form.locator('input[autocomplete="cc-csc"]').first().pressSequentially('123')
  await form.getByRole('textbox', { name: /Vollständiger Name/ }).fill('Product Tester')
  const address = form
    .getByRole('combobox', { name: /^Adresse/ })
    .or(form.getByRole('textbox', { name: /^Adresse/ }))
    .first()
  await address.fill('Testweg 1')
  const manual = form.getByText(/manuell/i)
  if (await manual.isVisible().catch(() => false)) await manual.click()
  else await address.press('Tab')
  await form.getByRole('textbox', { name: /Postleitzahl/ }).fill('50667')
  await form.getByRole('textbox', { name: /Ort|Stadt/ }).first().fill('Köln')
  await form.getByRole('button', { name: /abonnieren|starten/i }).last().click()
}
