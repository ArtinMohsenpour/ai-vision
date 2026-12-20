import { randomUUID } from 'node:crypto'
import { expect, test, type APIRequestContext } from '@playwright/test'

import type { Guide } from '../../src/payload-types.js'
import { richText } from '../../scripts/seed/lexical'
import { localizedPath } from '../../src/i18n/routing'
import { servicePath } from '../../src/lib/pages'
import { guidePath } from '../../src/lib/website/guides'
import { shopFixture, websiteOrdering } from '../helpers/shop'

const run = randomUUID().slice(0, 8)
const templateUrl = 'https://n8n.io/workflows/1234-e2e-test-template'

/** A Lexical table wider than a phone screen: four columns of long German words. */
function wideTable() {
  const cell = (text: string, header: boolean) => ({
    type: 'tablecell',
    version: 1,
    headerState: header ? 1 : 0,
    colSpan: 1,
    rowSpan: 1,
    backgroundColor: null,
    direction: 'ltr',
    format: '',
    indent: 0,
    children: richText(text).root.children,
  })
  const row = (texts: string[], header = false) => ({
    type: 'tablerow',
    version: 1,
    direction: 'ltr',
    format: '',
    indent: 0,
    children: texts.map((text) => cell(text, header)),
  })
  return {
    type: 'table',
    version: 1,
    direction: 'ltr',
    format: '',
    indent: 0,
    children: [
      row(
        ['Werkzeugvergleich', 'Datenschutzerklärung', 'Rechnungseingangsbuch', 'Betriebskosten'],
        true,
      ),
      row([
        'Selbstbetriebene Instanz',
        'Auftragsverarbeitung',
        'Belegübernahmeprozess',
        'Gleichbleibend',
      ]),
    ],
  }
}

function bodyWithTable() {
  const body = richText(
    '## Erster Abschnitt\n\nEin erfundener Absatz für den Test.\n\n- Erster Punkt\n- Zweiter Punkt',
  )
  return { root: { ...body.root, children: [...body.root.children, wideTable()] } }
}

let request: APIRequestContext
let shop: Awaited<ReturnType<typeof shopFixture>>
let serviceTitle: string
let serviceSlug: string
let hiddenServiceId: number | undefined
let authorId: number | undefined
let authorName: string
const guides: Guide[] = []
let deOnly: Guide
let bilingual: Guide
let orphan: Guide
const english = {
  title: `Bilingual guide ${run}`,
  summary: 'A made-up guide that exists in both languages.',
}

test.beforeAll(async ({ playwright }, testInfo) => {
  testInfo.setTimeout(120_000)
  request = await playwright.request.newContext({ baseURL: testInfo.project.use.baseURL })
  shop = await shopFixture(request)
  await shop.settings({ orderingEnabled: true })
  const service = await shop.createService(websiteOrdering(), `Ratgeber-Leistung ${run}`)
  serviceTitle = service.title
  serviceSlug = service.slug
  const { payload } = shop

  // Seeded through the Local API. The last write below goes through the REST API, so the
  // running site's cache hooks expire its cached pages (the test process can't).
  const hidden = await payload.create({
    collection: 'services',
    draft: true,
    data: {
      slug: `e2e-guides-hidden-${run}`,
      title: 'Unveröffentlichte Leistung',
      summary: 'Ein Entwurf, den Besucher nicht sehen.',
      sortOrder: 999,
      ordering: websiteOrdering(),
      _status: 'draft',
    },
  })
  hiddenServiceId = hidden.id
  authorName = `Testa Autorin ${run}`
  const author = await payload.create({
    collection: 'authors',
    locale: 'de',
    data: {
      name: authorName,
      slug: `e2e-autorin-${run}`,
      role: 'Testrolle',
      bio: 'Eine erfundene Kurzbiografie für Tests.',
    },
  })
  authorId = author.id
  await payload.update({
    collection: 'authors',
    id: author.id,
    locale: 'en',
    data: { role: 'Test role', bio: 'A made-up short bio for tests.' },
  })
  const create = async (name: string, data: Partial<Guide>) => {
    const guide = await payload.create({
      collection: 'guides',
      locale: 'de',
      data: {
        slug: `e2e-${name}-${run}`,
        summary: 'Ein erfundener Ratgeber für Tests.',
        body: richText('Ein erfundener Absatz für den Test.'),
        service: service.id,
        author: author.id,
        _status: 'published',
        ...data,
      } as Guide,
    })
    guides.push(guide)
    return guide
  }
  deOnly = await create('nur-deutsch', {
    title: `Nur auf Deutsch ${run}`,
    body: bodyWithTable() as Guide['body'],
    templateUrl,
    // Reviewed before the (edited) publish date, so no "Aktualisiert am".
    publishedAt: '2026-01-10T09:00:00.000Z',
    reviewedAt: '2026-01-05T09:00:00.000Z',
    faq: [
      { question: 'Ist das ein erfundener Test?', answer: richText('Ja, nur ein Test.') },
    ] as Guide['faq'],
    sources: [{ title: 'Erfundene Beispielquelle', url: 'https://example.test/quelle' }],
  })
  orphan = await create('ohne-leistung', {
    title: `Ohne öffentliche Leistung ${run}`,
    service: hidden.id,
  })
  bilingual = await create('zweisprachig', {
    title: `Zweisprachig ${run}`,
    publishedAt: '2026-01-10T09:00:00.000Z',
    reviewedAt: '2026-02-01T09:00:00.000Z',
  })
  const response = await request.patch(`/api/guides/${bilingual.id}?locale=en&depth=0`, {
    headers: shop.headers,
    data: { ...english, body: richText('A made-up paragraph for the test.'), _status: 'published' },
  })
  expect(response.ok()).toBe(true)
})

test.afterAll(async () => {
  // Deleted through the REST API, so the site's cached guide pages expire too.
  const remove = (path: string) => request.delete(path, { headers: shop.headers })
  try {
    for (const guide of guides) await remove(`/api/guides/${guide.id}`)
    if (authorId) await remove(`/api/authors/${authorId}`)
    if (hiddenServiceId) await remove(`/api/services/${hiddenServiceId}`)
  } finally {
    await shop.cleanup()
    await request.dispose()
  }
})

test('the index lists guides under their service, and English only translated ones', async ({
  page,
}) => {
  await page.goto('/ratgeber')
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  const group = page.locator('[data-guide-group]').filter({
    has: page.getByRole('heading', { name: serviceTitle, exact: true }),
  })
  await expect(group.getByRole('link', { name: deOnly.title })).toHaveAttribute(
    'href',
    `/ratgeber/${deOnly.slug}`,
  )
  await expect(group.getByRole('link', { name: bilingual.title })).toHaveAttribute(
    'href',
    `/ratgeber/${bilingual.slug}`,
  )
  // A guide whose service isn't public is still listed, outside the service groups.
  await expect(page.getByRole('link', { name: orphan.title })).toBeVisible()

  await page.goto('/en/guides')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.getByRole('link', { name: english.title })).toHaveAttribute(
    'href',
    `/en/guides/${bilingual.slug}`,
  )
  await expect(page.locator(`a[href*="${deOnly.slug}"]`)).toHaveCount(0)
  await expect(page.locator(`a[href*="${orphan.slug}"]`)).toHaveCount(0)
  await expect(page.getByText('Zweisprachig')).toHaveCount(0)
})

test('the index still renders while the Guides overview page is unpublished', async ({ page }) => {
  // An existing install gets the guides-overview global empty from its migration. Until the owner
  // publishes it, the index shows a heading from the messages instead of answering 404.
  const overview = await shop.payload.findGlobal({ slug: 'guides-overview', draft: false, depth: 0 })
  const setStatus = async (status: 'draft' | 'published') => {
    const response = await request.post('/api/globals/guides-overview?depth=0', {
      headers: shop.headers,
      data: { _status: status },
    })
    expect(response.ok()).toBe(true)
  }
  if (overview._status === 'published') await setStatus('draft')
  try {
    for (const [path, title, subtitle, guideTitle] of [
      ['/ratgeber', 'Ratgeber', 'Praktische Anleitungen zu unseren Leistungen.', deOnly.title],
      ['/en/guides', 'Guides', 'Practical guides on our services.', english.title],
    ]) {
      const response = await page.goto(path)
      expect(response?.status(), path).toBe(200)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(title)
      await expect(page.getByText(subtitle)).toBeVisible()
      await expect(page.getByRole('link', { name: guideTitle })).toBeVisible()
    }
  } finally {
    if (overview._status === 'published') await setStatus('published')
  }
})

test('a guide card shows its keyboard focus ring inside the card', async ({ page }) => {
  await page.goto('/ratgeber')
  const card = page.locator('[data-guide-list] a').first()
  await expect(card).toBeVisible()
  // Tab through the page until a guide card has the focus, like a keyboard user.
  for (let step = 0; step < 60; step++) {
    await page.keyboard.press('Tab')
    if (await card.evaluate((link) => link === document.activeElement)) break
  }
  const ring = await card.evaluate((link) => {
    const style = getComputedStyle(link, '::after')
    return {
      focusVisible: link.matches(':focus-visible'),
      style: style.outlineStyle,
      width: parseFloat(style.outlineWidth),
      offset: parseFloat(style.outlineOffset),
    }
  })
  expect(ring.focusVisible).toBe(true)
  expect(ring.style).not.toBe('none')
  expect(ring.width).toBeGreaterThan(0)
  // Drawn inside the card's edge, where the card's overflow clipping can't hide it.
  expect(ring.offset).toBeLessThanOrEqual(-ring.width)
})

test('a German-only guide shows every part, with its structured data', async ({
  page,
  baseURL,
}) => {
  const path = `/ratgeber/${deOnly.slug}`
  const response = await page.goto(path)
  expect(response?.status()).toBe(200)
  const article = page.locator('[data-guide]')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(deOnly.title)
  await expect(article.getByText(authorName).first()).toBeVisible()
  // Reviewed before it was published: only the publish date shows.
  const heading = article.locator('header')
  await expect(heading).toContainText('Veröffentlicht am 10. Januar 2026')
  await expect(heading).not.toContainText('Aktualisiert am')
  await expect(article.getByRole('table')).toContainText('Rechnungseingangsbuch')
  // The scroll box is a tab stop, so it is a named region for screen readers.
  await expect(article.getByRole('region', { name: 'Tabelle' })).toContainText('Betriebskosten')

  const template = article.getByRole('link', { name: 'Vorlage auf n8n.io' })
  await expect(template).toHaveAttribute('href', templateUrl)
  await expect(template).toHaveAttribute('rel', /\bnoopener\b/)

  await expect(article.getByText('Ist das ein erfundener Test?')).toBeVisible()
  const offer = article.locator('[data-offer]')
  await expect(offer).toContainText(/ab\s200\s€/)
  await expect(offer.getByRole('link', { name: 'Konfigurieren und bestellen' })).toHaveAttribute(
    'href',
    /^\/leistungen\/e2e-shop-[a-z0-9-]+\/order$/,
  )
  const sources = article.locator('[data-guide-sources] ol')
  await expect(sources.getByRole('link', { name: 'Erfundene Beispielquelle' })).toHaveAttribute(
    'href',
    'https://example.test/quelle',
  )
  const authorBox = article.locator('[data-guide-author]')
  await expect(authorBox).toContainText(authorName)
  await expect(authorBox).toContainText('Testrolle')
  await expect(authorBox.getByRole('link')).toHaveAttribute('href', '/ueber-uns')

  const schemas = await page.locator('script[type="application/ld+json"]').allTextContents()
  const graphs = schemas.map((schema) => JSON.parse(schema) as object)
  expect(graphs.length).toBeGreaterThan(0)
  expect(schemas.some((schema) => schema.includes('"@type":"Article"'))).toBe(true)

  // Review Focus 3: no English URL for a guide that exists only in German.
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    new URL(path, baseURL).href,
  )
  await expect(page.locator('link[rel="alternate"][hreflang="de"]')).toHaveAttribute(
    'href',
    new URL(path, baseURL).href,
  )
  await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveCount(1)
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveCount(0)
  const switcher = page.locator('a[hreflang="en"]').filter({ hasText: 'EN' }).first()
  await expect(switcher).toHaveAttribute('href', `/en/guides/${deOnly.slug}`)
})

test('the English URL of a German-only guide redirects to the English index', async ({
  page,
  baseURL,
}) => {
  const response = await request.get(`/en/guides/${deOnly.slug}`, { maxRedirects: 0 })
  expect(response.status()).toBe(307)
  expect(response.headers().location).toMatch(/\/en\/guides$/)

  // The language switcher on the German page lands there too.
  await page.goto(`/ratgeber/${deOnly.slug}`)
  await page.locator('a[hreflang="en"]').filter({ hasText: 'EN' }).first().click()
  await expect(page).toHaveURL(new URL('/en/guides', baseURL).href)
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
})

test('a guide in both languages has an English page with both alternates', async ({
  page,
  baseURL,
}) => {
  const path = `/en/guides/${bilingual.slug}`
  const response = await page.goto(path)
  expect(response?.status()).toBe(200)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(english.title)
  await expect(page.getByText(english.summary)).toBeVisible()
  // Reviewed after it was published: both dates show.
  const heading = page.locator('[data-guide] header')
  await expect(heading).toContainText('Published on January 10, 2026')
  await expect(heading).toContainText('Updated on February 1, 2026')
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute(
    'href',
    new URL(path, baseURL).href,
  )
  await expect(page.locator('link[rel="alternate"][hreflang="de"]')).toHaveAttribute(
    'href',
    new URL(`/ratgeber/${bilingual.slug}`, baseURL).href,
  )
})

test('unknown guides and invalid slugs answer 404', async () => {
  for (const path of [
    `/ratgeber/e2e-missing-${run}`,
    `/en/guides/e2e-missing-${run}`,
    '/ratgeber/Not_A_Slug',
  ]) {
    expect((await request.get(path, { maxRedirects: 0 })).status(), path).toBe(404)
  }
})

test('a guide whose service is not public renders without the closing offer', async ({ page }) => {
  const response = await page.goto(`/ratgeber/${orphan.slug}`)
  expect(response?.status()).toBe(200)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(orphan.title)
  await expect(page.locator('[data-guide-author]')).toContainText(authorName)
  await expect(page.locator('[data-offer]')).toHaveCount(0)
  await expect(page.locator('[data-guide-offer]')).toHaveCount(0)
})

test('at 390 × 844 guide pages never scroll sideways, and tables scroll in their own box', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const path of [`/ratgeber/${deOnly.slug}`, '/ratgeber', `/en/guides/${bilingual.slug}`]) {
    await page.goto(path)
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }))
    expect(overflow.scrollWidth, path).toBeLessThanOrEqual(overflow.clientWidth)
  }
  await page.goto(`/ratgeber/${deOnly.slug}`)
  const box = page.locator('[data-guide] [data-table-scroll]')
  const sizes = await box.evaluate((element) => ({
    scrollWidth: element.scrollWidth,
    clientWidth: element.clientWidth,
  }))
  // The table is wider than the phone, so it scrolls inside its box instead of the page.
  expect(sizes.scrollWidth).toBeGreaterThan(sizes.clientWidth)
})

test('the sitemap lists a German-only guide once and a bilingual guide in both languages', async () => {
  const response = await request.get('/sitemap.xml')
  expect(response.status()).toBe(200)
  const xml = await response.text()
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, loc]) => new URL(loc).pathname)
  const german = (guide: Guide) => localizedPath('de', guidePath(guide.slug))
  const englishPath = (guide: Guide) => localizedPath('en', guidePath(guide.slug))
  expect(locs).toContain(german(deOnly))
  expect(locs).not.toContain(englishPath(deOnly))
  expect(xml).not.toContain(englishPath(deOnly))
  expect(locs).toContain(german(bilingual))
  expect(locs).toContain(englishPath(bilingual))
  // Both languages point at each other, and German is the default.
  expect(xml).toMatch(new RegExp(`hreflang="x-default"[^>]*${german(bilingual)}`))
})

test('the service page links to its guides, in German and English where translated', async ({
  page,
}) => {
  const related = page.locator('[data-related-guides]')
  await page.goto(localizedPath('de', servicePath(serviceSlug)))
  // One heading for the list; no second group heading repeating the service's name.
  await expect(related.getByRole('heading', { level: 2 })).toHaveText(['Ratgeber zu dieser Leistung'])
  await expect(related.locator('[data-guide-group]')).toHaveCount(0)
  await expect(related.getByRole('link', { name: deOnly.title })).toHaveAttribute(
    'href',
    localizedPath('de', guidePath(deOnly.slug)),
  )
  await expect(related.getByRole('link', { name: bilingual.title })).toBeVisible()

  await page.goto(localizedPath('en', servicePath(serviceSlug)))
  await expect(related.getByRole('link', { name: english.title })).toHaveAttribute(
    'href',
    localizedPath('en', guidePath(bilingual.slug)),
  )
  await expect(related.locator(`a[href*="${deOnly.slug}"]`)).toHaveCount(0)
})
