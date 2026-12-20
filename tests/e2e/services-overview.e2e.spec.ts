import { expect, test } from '@playwright/test'

import { shopFixture, websiteOrdering } from '../helpers/shop'

test('the shared Service cards block displays live prices only when enabled', async ({
  page,
  request,
}) => {
  const shop = await shopFixture(request)
  try {
    const target = await shop.createService(websiteOrdering(), 'Live package test')
    const quote = await shop.createService({ mode: 'quote' }, 'Quote package test')
    const host = await shop.createService({ mode: 'off' }, 'Service cards fixture')
    await shop.updateService(host.id, {
      sections: [
        {
          blockType: 'fullWidth',
          column1: {
            content: [
              { type: 'services', services: [target.id] },
              { type: 'services', services: [target.id, quote.id], showServicePrices: true },
            ],
          },
        },
      ],
    })
    await shop.settings({ orderingEnabled: true, vatRate: '19' })
    await page.goto(`/en/services/${host.slug}`)
    const cards = page.locator('[data-service-cards]')
    await expect(cards).toHaveCount(2)
    const plain = cards.nth(0)
    const priced = cards.nth(1)
    await expect(plain.locator('[data-service-package]')).toHaveCount(0)
    await expect(priced.locator('[data-service-package="order"]')).toContainText('from €200')
    await expect(priced.locator('[data-service-package="order"]')).toContainText('plus 19% VAT')
    await expect(
      priced.getByRole('link', { name: 'Configure · Live package test' }),
    ).toHaveAttribute('href', `/en/services/${target.slug}/order`)
    await expect(
      priced.getByRole('link', { name: 'Request a quote · Quote package test' }),
    ).toHaveAttribute('href', `/en/services/${quote.slug}/quote`)

    await shop.settings({ orderingEnabled: false, vatRate: '0' })
    await shop.updateService(target.id, {
      ordering: { ...target.ordering, basePrice: 27500, baseDays: 9 },
    })
    await page.reload()
    await expect(priced.locator('[data-service-package="inquiry"]')).toContainText('from €275')
    await expect(priced.locator('[data-service-package="inquiry"]')).toContainText('9 working days')
    await expect(
      priced.getByRole('link', { name: 'Request a quote · Live package test' }),
    ).toHaveAttribute('href', `/en/services/${target.slug}/quote`)

    await shop.updateService(quote.id, { active: false })
    await page.reload()
    await expect(priced.getByRole('link', { name: 'Learn more · Live package test' })).toBeVisible()
    await expect(priced.getByRole('link', { name: 'Learn more · Quote package test' })).toHaveCount(0)
    expect((await request.get(`/en/services/${quote.slug}`)).status()).toBe(404)

    await shop.updateService(quote.id, { active: true })
    await page.reload()
    await expect(priced.getByRole('link', { name: 'Request a quote · Quote package test' })).toBeVisible()
  } finally {
    await shop.cleanup()
  }
})

test('the services overview uses localized canonical URLs and describes the published catalog', async ({
  page,
  request,
  baseURL,
}) => {
  const redirect = await request.get('/services?ref=old', { maxRedirects: 0 })
  expect(redirect.status()).toBe(308)
  expect(new URL(redirect.headers().location, baseURL).pathname).toBe('/leistungen')
  expect(new URL(redirect.headers().location, baseURL).search).toBe('?ref=old')
  for (const [locale, route] of [
    ['de', '/leistungen'],
    ['en', '/en/services'],
  ]) {
    await page.goto(route)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      new URL(route, baseURL).href,
    )
    await expect(page.locator('link[hreflang="de"]')).toHaveAttribute(
      'href',
      new URL('/leistungen', baseURL).href,
    )
    await expect(page.locator('link[hreflang="en"]')).toHaveAttribute(
      'href',
      new URL('/en/services', baseURL).href,
    )
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      /^https?:\/\//,
    )
    const schemas = await page.locator('script[type="application/ld+json"]').allTextContents()
    expect(
      schemas.some(
        (schema) => schema.includes('OfferCatalog') && schema.includes('BreadcrumbList'),
      ),
    ).toBe(true)
    expect(schemas.some((schema) => schema.includes('FAQPage'))).toBe(true)
    await expect(
      page.getByRole('link', {
        name: locale === 'de' ? 'Pakete und Preise' : 'Packages and pricing',
        exact: true,
      }),
    ).toBeVisible()
    const switcher = page
      .locator('a[hreflang]')
      .filter({ hasText: locale === 'de' ? 'EN' : 'DE' })
      .first()
    await expect(switcher).toHaveAttribute('href', locale === 'de' ? '/en/services' : '/leistungen')
  }
  const sitemap = await request.get('/sitemap.xml')
  expect(await sitemap.text()).toContain(`<loc>${new URL('/leistungen', baseURL).href}</loc>`)
})
