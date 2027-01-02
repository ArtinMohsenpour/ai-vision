import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'

import { getLocalTestPayload } from '../helpers/seedUser'
import { shopFixture } from '../helpers/shop'

const TRY_ON = '/produkte/brillen-anprobe'
const DEMO = 'https://klarvik-optik.vercel.app'

// Ordering itself is tested in product-orders.e2e.spec.ts. Here the shop is closed, as on a site
// before its launch: prices show, and every button leads to the contact form.
let shop: Awaited<ReturnType<typeof shopFixture>>
test.beforeAll(async ({ playwright, baseURL }) => {
  shop = await shopFixture(await playwright.request.newContext({ baseURL }))
  await shop.settings({ orderingEnabled: false })
})
test.afterAll(() => shop.cleanup())

test('the menu leads to the products, and from there to the try-on', async ({ page }) => {
  await page.goto('/')
  const menu = page.getByRole('navigation', { name: 'Hauptnavigation' })
  await menu.getByRole('link', { name: 'Produkte', exact: true }).click()
  await expect(page).toHaveURL(/\/produkte$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fertige Software statt Einzelanfertigung')

  const products = page.locator('[data-product-list] article')
  await expect(products.first()).toHaveAttribute('data-product', 'available')
  const taxful = products.filter({ hasText: 'Taxful' })
  await expect(taxful).toContainText('In Vorbereitung')
  await expect(taxful.getByRole('link')).toHaveCount(1)

  await page.getByRole('link', { name: 'Brillen-Anprobe', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`${TRY_ON}$`))
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Brillen-Anprobe')
})

test('the product page shows the demo, says honestly what it is, and its prices', async ({ page }) => {
  await page.goto(TRY_ON)
  const hero = page.locator('[data-product-hero]')
  const demo = hero.getByRole('link', { name: /^Live ausprobieren/ })
  await expect(demo).toHaveAttribute('href', `${DEMO}/brillen/atlantic`)
  await expect(demo).toHaveAttribute('target', '_blank')
  await expect(demo).toHaveAttribute('rel', /noopener/)
  await expect(hero).toContainText('unserem erfundenen Beispielladen')
  await expect(hero.locator('[data-free-trial]')).toContainText('1 Monat kostenlos testen')
  await expect(hero).toContainText(/Ab 9,95\s€ im Monat · Die Demo/)
  await expect(hero).toContainText('Die Person ist mit KI erstellt')
  const picture = hero.getByRole('img', { name: /blaue Brille/ })
  await expect(picture).toBeVisible()
  expect(await picture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
  const packages = page.locator('[data-product-packages] article')
  await expect(packages.getByRole('heading')).toHaveText(['Bis 30 Brillen', 'Bis 150 Brillen', 'Bis 500 Brillen', 'Bis 1.000 Brillen'])
  for (const [index, price] of [/^9,95\s€/, /^24,95\s€/, /^49,95\s€/, /^99\s€/].entries()) {
    await expect(packages.nth(index).getByText(price)).toBeVisible()
    await expect(packages.nth(index).getByText('Erster Monat kostenlos')).toBeVisible()
  }
  await expect(page.locator('#pakete [data-free-trial]')).toContainText('1 Monat kostenlos testen')
  await expect(page.getByText('Die Online-Bestellung ist noch nicht geöffnet')).toBeVisible()
  await expect(packages.first().getByRole('link', { name: /^Anfragen/ })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Mehr als 1.000 Brillen? Schreiben Sie uns.' })).toHaveAttribute('href', /\/kontakt\?product=brillen-anprobe/)
  await expect(page.getByRole('heading', { name: 'Was die Anprobe kann und was nicht' })).toBeVisible()
})

test('"Anfragen" opens the contact form with the product, and the enquiry keeps it', async ({ page }) => {
  const email = `product-${randomUUID()}@example.test`
  const payload = await getLocalTestPayload()
  try {
    await page.goto(TRY_ON)
    await page.locator('[data-product-hero]').getByRole('link', { name: 'Anfragen' }).click()
    await expect(page).toHaveURL(/\/kontakt\?product=brillen-anprobe#contact-form$/)
    await expect(page.getByLabel('Worum geht es?')).toHaveValue('product')
    await expect(page.getByLabel('Welches Produkt?')).toHaveValue('brillen-anprobe')
    await page.waitForLoadState('networkidle')
    await page.getByLabel('Vor- und Nachname').fill('Product Test')
    await page.getByLabel('E-Mail-Adresse').fill(email)
    await page.getByLabel('Ihre Nachricht').fill('Wir möchten 20 Brillen zeigen.')
    await page.getByRole('button', { name: 'Nachricht senden' }).click()
    await expect(page.getByText(/Ihre Nachricht wurde gesendet/)).toBeVisible()
    const { docs } = await payload.find({
      collection: 'form-submissions',
      where: { email: { equals: email } },
    })
    expect(docs).toHaveLength(1)
    expect(docs[0]).toMatchObject({ topic: 'product', productTitle: 'Brillen-Anprobe' })
  } finally {
    await payload.delete({ collection: 'form-submissions', where: { email: { equals: email } } })
  }
})

test('the contact form stays as it was without a product, and a wrong one is ignored', async ({ page }) => {
  for (const path of ['/kontakt', '/kontakt?product=unknown', '/kontakt?product=%3Cscript%3E']) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    await expect(page.getByLabel('Worum geht es?')).toHaveValue('')
    await expect(page.getByLabel('Welches Produkt?')).toHaveCount(0)
  }
  await page.getByLabel('Worum geht es?').selectOption('product')
  await expect(page.getByLabel('Welches Produkt?').getByRole('option')).toHaveText([
    'Produkt auswählen',
    'Brillen-Anprobe',
    'Taxful',
  ])
  await page.getByLabel('Worum geht es?').selectOption('project')
  await expect(page.getByLabel('Welches Produkt?')).toHaveCount(0)
})

test('English has its own addresses, texts and demo', async ({ page }) => {
  await page.goto('/en/products/brillen-anprobe')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Glasses try-on')
  await expect(
    page.locator('[data-product-hero]').getByRole('link', { name: /^Try it live/ }),
  ).toHaveAttribute('href', `${DEMO}/en/glasses/atlantic`)
  await expect(page.locator('link[rel="alternate"][hreflang="de"]')).toHaveAttribute(
    'href',
    new RegExp(`${TRY_ON}$`),
  )
})

test('addresses lead to one place, and nothing unfinished has a page', async ({ request }) => {
  const status = async (path: string) => (await request.get(path, { maxRedirects: 0 })).status()
  expect(await status('/products/brillen-anprobe')).toBe(308)
  expect(await status('/en/produkte')).toBe(308)
  expect(await status('/produkte/taxful')).toBe(404)
  expect(await status('/produkte/unknown')).toBe(404)
  expect(await status('/produkte/taxful/order')).toBe(404)
  // Closed: the order page sends people to the contact form.
  expect(await status('/produkte/brillen-anprobe/order')).toBe(307)
  // The live preview answers only the admin.
  expect(await status('/preview/products/1')).toBe(404)
  const sitemap = await (await request.get('/sitemap.xml')).text()
  for (const path of ['/produkte<', `${TRY_ON}<`, '/en/products<']) expect(sitemap).toContain(path)
  expect(sitemap).not.toContain('taxful')
})

test('fits phones and tablets, and the enquiry button stays within reach', async ({ page }) => {
  for (const width of [320, 390, 768, 1024]) {
    await page.setViewportSize({ width, height: 800 })
    for (const path of ['/produkte', TRY_ON, '/en/products']) {
      await page.goto(path)
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        `${path} at ${width}`,
      ).toBe(true)
    }
  }
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto(TRY_ON)
  const bar = page.locator('[data-sticky-cta]')
  await expect(bar).toHaveAttribute('data-sticky-cta', 'hidden')
  await page.getByRole('heading', { name: 'Häufige Fragen' }).scrollIntoViewIfNeeded()
  await expect(bar).toHaveAttribute('data-sticky-cta', 'visible')
  await expect(bar.getByRole('link', { name: 'Anfragen' })).toBeVisible()
})
