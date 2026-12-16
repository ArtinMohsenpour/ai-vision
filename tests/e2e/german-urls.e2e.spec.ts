import { expect, test, type APIRequestContext } from '@playwright/test'

import { openOrderPage, shopFixture, websiteOrdering } from '../helpers/shop'

/** Fixed pages: Payload global, German path, English path, and the German path before the change. */
const pages = [
  ['about', '/ueber-uns', '/en/about', '/about'],
  ['pricing', '/preise', '/en/pricing', '/pricing'],
  ['how-it-works', '/so-arbeiten-wir', '/en/how-it-works', '/how-it-works'],
  ['contact', '/kontakt', '/en/contact', '/contact'],
  ['privacy', '/datenschutz', '/en/privacy', '/privacy'],
  ['terms', '/agb', '/en/terms', '/terms'],
  ['services-overview', '/leistungen', '/en/services', '/services'],
  ['guides-overview', '/ratgeber', '/en/guides', '/guides'],
] as const

async function pageTitle(request: APIRequestContext, slug: string, locale: string) {
  const response = await request.get(`/api/globals/${slug}`, { params: { locale, depth: 0 } })
  expect(response.ok()).toBe(true)
  return ((await response.json()) as { title: string }).title.trim()
}

test('serves every page at its German and its English path', async ({ page, request }) => {
  test.setTimeout(120_000)
  const shop = await shopFixture(request)
  try {
    await shop.settings({ orderingEnabled: true })
    const service = await shop.createService(websiteOrdering(), 'German URL test')
    const visit = async (path: string, locale: string) => {
      const response = await page.goto(path)
      expect(response?.status(), path).toBe(200)
      // Served directly, not through a redirect.
      expect(new URL(page.url()).pathname, path).toBe(path)
      await expect(page.locator('html')).toHaveAttribute('lang', locale)
      return page.getByRole('heading', { level: 1 })
    }

    for (const [slug, de, en] of pages) {
      for (const [locale, path] of [
        ['de', de],
        ['en', en],
      ] as const) {
        await expect(await visit(path, locale)).toHaveText(await pageTitle(request, slug, locale))
      }
    }
    for (const [locale, prefix] of [
      ['de', '/leistungen'],
      ['en', '/en/services'],
    ] as const) {
      await expect(await visit(`${prefix}/${service.slug}`, locale)).toHaveText(service.title)
      for (const suffix of ['/order', '/quote']) {
        const heading = await visit(`${prefix}/${service.slug}${suffix}`, locale)
        await expect(heading).toContainText(service.title)
      }
    }
  } finally {
    await shop.cleanup()
  }
})

test('redirects old German and wrong-language URLs once, with 308', async ({
  page,
  request,
  baseURL,
}) => {
  for (const [, de, en, old] of pages) {
    for (const [from, to] of [
      [old, de],
      [`/de${old}`, de],
      [`/de${de}`, de],
      [`/en${de}`, en],
    ]) {
      const response = await request.get(from, { maxRedirects: 0 })
      expect(response.status(), from).toBe(308)
      const location = new URL(response.headers().location, baseURL)
      expect(location.pathname, from).toBe(to)
      // No chains: the target answers directly.
      expect((await request.get(location.href, { maxRedirects: 0 })).status(), to).toBe(200)
    }
  }

  // Review Focus 1: saved selections, Stripe cancel links and emails keep their query.
  const services = await request.get('/api/services', {
    params: { locale: 'de', depth: 0, limit: 50, sort: 'sortOrder' },
  })
  expect(services.ok()).toBe(true)
  const { docs } = (await services.json()) as {
    docs: { slug: string; ordering?: { mode?: string } }[]
  }
  const orderable = docs.find(({ ordering }) => ordering?.mode === 'order')
  expect(orderable, 'a seeded service that can be ordered').toBeTruthy()
  const slug = orderable!.slug
  const response = await request.get(`/services/${slug}/order?extras=a,b&code=X`, {
    maxRedirects: 0,
  })
  expect(response.status()).toBe(308)
  const location = new URL(response.headers().location, baseURL)
  expect(location.pathname).toBe(`/leistungen/${slug}/order`)
  // Next.js rebuilds the query before the proxy sees it, so the comma may arrive as %2C;
  // the decoded values are what the order page reads.
  expect([...location.searchParams]).toEqual([
    ['extras', 'a,b'],
    ['code', 'X'],
  ])

  // The browser keeps the hash across the redirect.
  await page.goto('/about?ref=nav#team')
  await expect(page).toHaveURL(new URL('/ueber-uns?ref=nav#team', baseURL).href)
})

test('a saved selection on an old German order URL survives the redirect', async ({
  page,
  request,
}) => {
  const shop = await shopFixture(request)
  try {
    await shop.settings({ orderingEnabled: true })
    const service = await shop.createService(websiteOrdering(), 'German URL selection test')
    const [cms, chat] = service.ordering!.extras!.map((extra) => extra.id!)
    await openOrderPage(page, `/services/${service.slug}/order?extras=${cms},${chat}`)
    expect(new URL(page.url()).pathname).toBe(`/leistungen/${service.slug}/order`)
    await expect(page.getByRole('button', { name: /^CMS/ })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('button', { name: /^AI chatbot/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  } finally {
    await shop.cleanup()
  }
})

test('canonical, hreflang and the language switcher use the public paths', async ({
  page,
  baseURL,
}) => {
  for (const [path, other] of [
    ['/ueber-uns', '/en/about'],
    ['/en/about', '/ueber-uns'],
  ]) {
    await page.goto(path)
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      new URL(path, baseURL).href,
    )
    await expect(page.locator('link[rel="alternate"][hreflang="de"]')).toHaveAttribute(
      'href',
      new URL('/ueber-uns', baseURL).href,
    )
    await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute(
      'href',
      new URL('/en/about', baseURL).href,
    )
    const otherLocale = path === '/ueber-uns' ? 'en' : 'de'
    await expect(page.locator(`a[hreflang="${otherLocale}"]`).first()).toHaveAttribute(
      'href',
      other,
    )
  }
  // On /en/about, switching to German lands on /ueber-uns.
  await page.locator('a[hreflang="de"]').filter({ visible: true }).first().click()
  await expect(page).toHaveURL(new URL('/ueber-uns', baseURL).href)
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
})

test('the sitemap lists the new German URLs and none of the old ones', async ({
  request,
  baseURL,
}) => {
  const origin = new URL(baseURL!).origin
  const sitemap = await (await request.get('/sitemap.xml')).text()
  expect(sitemap).toContain(`<loc>${origin}/ueber-uns</loc>`)
  expect(sitemap).toContain(`<loc>${origin}/leistungen/`)
  for (const [, de, en, old] of pages) {
    expect(sitemap).not.toContain(`${origin}${old}`)
    // Pages set to noindex (the legal pages) are left out in both languages.
    expect(sitemap.includes(`<loc>${origin}${de}</loc>`), de).toBe(
      sitemap.includes(`<loc>${origin}${en}</loc>`),
    )
  }
})
