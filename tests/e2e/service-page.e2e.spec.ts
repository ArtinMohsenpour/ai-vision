import { expect, test } from '@playwright/test'

import { shopFixture, websiteOrdering } from '../helpers/shop'

test.describe('Service page', () => {
  test.describe.configure({ mode: 'serial' })

  test('shows live price facts, bold highlights and no repeated key points', async ({ page, request }) => {
    const shop = await shopFixture(request)
    try {
      await shop.settings({ orderingEnabled: true, vatRate: '0' })
      const service = await shop.createService(websiteOrdering(), 'Service page test')
      await shop.updateService(service.id, {
        heroFeatures: [{ label: 'Fast to load' }, { label: 'Built for phones' }],
        keyPoints: [{ text: '**Fast to load** and built for phones' }],
        sections: [
          {
            blockType: 'fullWidth',
            tone: 'plain',
            alignment: 'top',
            column1: {
              content: [
                { type: 'steps', steps: [{ title: 'Order', text: 'Pay **securely with Stripe**.' }, { title: 'Launch' }] },
              ],
            },
          },
        ] as never,
      })
      await page.goto(`/en/services/${service.slug}`)

      // Price facts come live from the package and the shop's VAT setting.
      const facts = page.getByRole('list', { name: 'Price and delivery' }).getByRole('listitem')
      await expect(facts).toHaveText(['from €200', 'one-off · no VAT added (§19 UStG)', 'Ready in about 7 working days'])
      // Key points would repeat the highlights, so they stay hidden while highlights exist.
      await expect(page.locator('[data-key-points]')).toHaveCount(0)
      await expect(page.locator('[data-timeline] strong')).toHaveText('securely with Stripe')

      // Without highlights, the key points show as "At a glance", with bold text.
      await shop.updateService(service.id, { heroFeatures: [] })
      await page.goto(`/en/services/${service.slug}`)
      const keyPoints = page.locator('[data-key-points]')
      await expect(keyPoints.getByRole('heading', { name: 'At a glance' })).toBeVisible()
      await expect(keyPoints.locator('strong')).toHaveText('Fast to load')
      await expect(keyPoints).not.toContainText('**')
    } finally {
      await shop.cleanup()
    }
  })

  test('keeps the price and order button in reach on a phone once the heading scrolls away', async ({
    page,
    request,
  }) => {
    const shop = await shopFixture(request)
    try {
      await shop.settings({ orderingEnabled: true })
      const service = await shop.createService(websiteOrdering(), 'Sticky order test')
      await shop.updateService(service.id, {
        sections: [
          {
            blockType: 'fullWidth',
            tone: 'plain',
            alignment: 'top',
            column1: {
              content: [{ type: 'cards', cards: Array.from({ length: 9 }, (_, index) => ({ title: `Card ${index + 1}`, text: 'Some text.' })) }],
            },
          },
        ] as never,
      })
      await page.setViewportSize({ width: 375, height: 812 })
      await page.goto(`/en/services/${service.slug}`)
      const bar = page.locator('[data-sticky-cta]')
      await expect(bar).toHaveAttribute('data-sticky-cta', 'hidden')
      await expect(bar.getByRole('link')).toBeHidden()

      await page.locator('[data-service-actions]').evaluate(() => window.scrollTo(0, document.body.scrollHeight))
      await expect(bar).toHaveAttribute('data-sticky-cta', 'visible')
      await expect(bar).toContainText('from €200')
      await expect(bar.getByRole('link', { name: 'Configure and order' })).toHaveAttribute(
        'href',
        `/en/services/${service.slug}/order`,
      )
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow).toBeLessThanOrEqual(0)

      // Large screens never show it.
      await page.setViewportSize({ width: 1280, height: 900 })
      await expect(bar).toBeHidden()
    } finally {
      await shop.cleanup()
    }
  })
})
