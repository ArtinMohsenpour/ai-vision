import { expect, test, type Page } from '@playwright/test'

import { shopFixture, websiteOrdering } from '../helpers/shop'

type Fixture = Awaited<ReturnType<typeof shopFixture>>

/** A published service page using every new content item, with a package item for `target`. */
async function contentPage(shop: Fixture) {
  const target = await shop.createService(websiteOrdering(), 'Package target')
  const page = await shop.createService({ mode: 'off' }, 'Content items page')
  const offer = (layout: string) => ({
    type: 'offer',
    offerService: target.id,
    offerLayout: layout,
  })
  await shop.updateService(page.id, {
    sections: [
      {
        blockType: 'fullWidth',
        tone: 'plain',
        alignment: 'top',
        column1: {
          content: [
            {
              type: 'facts',
              facts: [
                { value: 'DE · EN', label: 'Two languages' },
                { value: 'Stripe', label: 'Secure payment' },
              ],
            },
            {
              type: 'cards',
              cards: [{ title: 'Fast pages', text: 'Short load times.', icon: 'speed' }],
            },
            {
              type: 'steps',
              steps: [
                { title: 'Configure', note: 'online' },
                { title: 'Kick-off' },
                { title: 'Launch' },
              ],
            },
            offer('extras'),
          ],
        },
      },
      {
        blockType: 'fullWidth',
        tone: 'accent',
        alignment: 'top',
        column1: { content: [offer('compact')] },
      },
    ] as never,
  })
  return { target, page }
}

const offerCard = (page: Page) => page.locator('[data-offer="extras"]')
const compact = (page: Page) => page.locator('[data-offer="compact"]')

test.describe('Page content items', () => {
  test.describe.configure({ mode: 'serial' })

  test('shows key facts, icon cards, a timeline and the live package while ordering is closed', async ({
    page,
    request,
  }) => {
    const shop = await shopFixture(request)
    try {
      await shop.settings({ orderingEnabled: false, priceNote: 'Test price note' })
      const { target, page: service } = await contentPage(shop)
      await page.goto(`/en/services/${service.slug}`)

      await expect(page.locator('[data-facts]')).toContainText('DE · EN')
      await expect(page.locator('[data-facts]')).toContainText('Two languages')
      await expect(page.locator('li', { hasText: 'Fast pages' }).locator('svg')).toHaveCount(1)
      await expect(page.locator('[data-timeline] > li')).toHaveCount(3)
      await expect(page.locator('[data-timeline]')).toContainText('online')

      const card = offerCard(page)
      await expect(card).toContainText('Simple website')
      await expect(card).toContainText('from €200')
      await expect(card).toContainText('Up to 5 pages')
      await expect(card).toContainText('CMS')
      await expect(card).toContainText('+€350')
      await expect(card).toContainText('Online ordering is closed right now')
      await expect(card).toContainText('Test price note')
      await expect(card.getByRole('link', { name: 'Configure and order' })).toHaveCount(0)
      await expect(card.getByRole('link', { name: 'Start a project' })).toHaveAttribute(
        'href',
        `/en/services/${target.slug}/quote`,
      )
      await expect(compact(page)).toContainText('from €200')
      await expect(compact(page).getByRole('link', { name: 'Start a project' })).toBeVisible()
    } finally {
      await shop.cleanup()
    }
  })

  test('leads to the order page once ordering is open', async ({ page, request }) => {
    const shop = await shopFixture(request)
    try {
      await shop.settings({ orderingEnabled: true })
      const { target, page: service } = await contentPage(shop)
      await page.goto(`/en/services/${service.slug}`)
      const orderHref = `/en/services/${target.slug}/order`

      await expect(
        offerCard(page).getByRole('link', { name: 'Configure and order' }),
      ).toHaveAttribute('href', orderHref)
      await expect(
        offerCard(page).getByRole('link', { name: 'Ask for a custom quote' }),
      ).toHaveAttribute('href', `/en/services/${target.slug}/quote`)
      await expect(offerCard(page)).not.toContainText('Online ordering is closed')
      await compact(page).getByRole('link', { name: 'Configure and order' }).click()
      await expect(page).toHaveURL(new RegExp(`${orderHref}$`))
      await expect(page.getByRole('heading', { level: 1 })).toContainText('Package target')
    } finally {
      await shop.cleanup()
    }
  })

  test('shows proof tags, brand logos, step icons, customer quotes and who-we-help cards', async ({
    page,
    request,
  }) => {
    const shop = await shopFixture(request)
    try {
      const target = await shop.createService({ mode: 'off' }, 'Use case target')
      const service = await shop.createService({ mode: 'off' }, 'Home blocks page')
      await shop.updateService(service.id, {
        sections: [
          {
            blockType: 'fullWidth',
            tone: 'surface',
            alignment: 'top',
            headingPosition: 'beside',
            title: 'Why work with us',
            column1: {
              content: [
                {
                  type: 'cards',
                  cards: [
                    { title: 'Fixed prices', text: 'Known **up front**.', icon: 'payment', tag: 'Fixed price per package', logos: ['hetzner', 'stripe'] },
                    { title: 'Small teams', text: 'Sized to fit.' },
                  ],
                },
              ],
            },
          },
          {
            blockType: 'fullWidth',
            tone: 'plain',
            alignment: 'top',
            column1: {
              content: [
                {
                  type: 'steps',
                  steps: [
                    { title: 'Talk', icon: 'chatbot', logos: ['googlemeet'] },
                    { title: 'Build' },
                  ],
                },
                {
                  type: 'testimonials',
                  testimonials: [
                    { quote: 'Bookings now come in at night too.', name: 'Jane Doe', role: 'Owner, Café' },
                    { quote: 'Clear price, quick launch.', name: 'Max' },
                  ],
                },
                {
                  type: 'useCases',
                  useCases: [
                    { title: 'Restaurants', problem: 'The phone never stops.', solution: 'An AI assistant takes bookings.', icon: 'restaurant', service: target.id, logos: ['whatsapp'] },
                    { title: 'Trades', problem: 'Jobs on paper.', solution: 'A simple app.' },
                  ],
                },
              ],
            },
          },
        ] as never,
      })
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto(`/en/services/${service.slug}`)

      await expect(page.locator('li', { hasText: 'Fixed prices' })).toContainText('Fixed price per package')
      // **Double asterisks** turn into bold text, without the asterisks.
      await expect(page.locator('li', { hasText: 'Fixed prices' }).locator('strong')).toHaveText('up front')
      await expect(page.locator('li', { hasText: 'Fixed prices' })).not.toContainText('**')
      // Wide screens put the title to the left of the cards.
      const beside = page.locator('[data-heading="beside"]')
      const title = await beside.getByRole('heading', { name: 'Why work with us' }).boundingBox()
      const cardBox = await beside.locator('li', { hasText: 'Fixed prices' }).boundingBox()
      expect(title!.x + title!.width).toBeLessThanOrEqual(cardBox!.x)
      expect(cardBox!.y).toBeLessThan(title!.y + title!.height)

      // Logos are single-color, named for screen readers; unknown values are skipped.
      const fixed = page.locator('li', { hasText: 'Fixed prices' })
      await expect(fixed.getByRole('img', { name: 'Hetzner' })).toBeVisible()
      await expect(fixed.getByRole('img', { name: 'Stripe' })).toBeVisible()
      await expect(page.locator('li', { hasText: 'Small teams' }).locator('[data-brand-marks]')).toHaveCount(0)
      // A step with an icon shows it in the circle and keeps its number on a badge.
      const talk = page.locator('[data-timeline] > li').first()
      await expect(talk.locator('svg').first()).toBeVisible()
      await expect(talk.getByText('1', { exact: true })).toBeVisible()
      await expect(talk.getByRole('img', { name: 'Google Meet' })).toBeVisible()
      await expect(page.locator('[data-timeline] > li').nth(1)).toContainText('2')

      const quotes = page.locator('[data-testimonials] figure')
      await expect(quotes).toHaveCount(2)
      await expect(quotes.first().locator('blockquote')).toHaveText('Bookings now come in at night too.')
      await expect(quotes.first().locator('figcaption')).toContainText('JD')
      await expect(quotes.first().locator('figcaption')).toContainText('Owner, Café')

      const cases = page.locator('[data-use-cases] > li')
      await expect(cases).toHaveCount(2)
      await expect(cases.first().getByRole('link', { name: 'Use case target' })).toHaveAttribute(
        'href',
        `/en/services/${target.slug}`,
      )
      await expect(cases.nth(1).getByRole('link')).toHaveCount(0)
      await expect(cases.first().getByRole('img', { name: 'WhatsApp' })).toBeVisible()

      // On a phone the title sits above the cards and nothing scrolls sideways.
      await page.setViewportSize({ width: 375, height: 812 })
      const phoneTitle = await beside.getByRole('heading', { name: 'Why work with us' }).boundingBox()
      const phoneCard = await beside.locator('li', { hasText: 'Fixed prices' }).boundingBox()
      expect(phoneCard!.y).toBeGreaterThan(phoneTitle!.y + phoneTitle!.height)
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow).toBeLessThanOrEqual(0)
    } finally {
      await shop.cleanup()
    }
  })

  test('shows a featured pricing card with live VAT wording, editor cards and a comparison table', async ({
    page,
    request,
  }) => {
    const shop = await shopFixture(request)
    try {
      await shop.settings({ orderingEnabled: true, vatRate: '0' })
      const target = await shop.createService({ ...websiteOrdering(), maintenancePrice: 5000 }, 'Pricing target')
      const service = await shop.createService({ mode: 'off' }, 'Pricing blocks page')
      await shop.updateService(service.id, {
        sections: [
          {
            blockType: 'fullWidth',
            tone: 'plain',
            alignment: 'top',
            column1: {
              content: [
                {
                  type: 'pricing',
                  pricingServices: [target.id],
                  pricingCards: [
                    {
                      title: 'Maintenance & care',
                      price: 'Monthly, by agreement',
                      features: [{ text: 'Reduced hourly rate' }],
                      button: { label: 'Ask about maintenance', link: { type: 'internal', page: 'contact', newTab: false } },
                    },
                  ],
                },
                {
                  type: 'comparison',
                  tableColumns: [{ label: 'Without maintenance' }, { label: 'With maintenance plan', highlight: true }],
                  tableRows: [
                    { label: 'Security fixes', cells: [{ value: 'no' }, { value: 'yes' }] },
                    { label: 'Hourly rate', cells: [{ value: 'text', text: 'Standard' }, { value: 'text', text: 'Reduced' }] },
                  ],
                },
              ],
            },
          },
        ] as never,
      })
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto(`/en/services/${service.slug}`)

      // One chosen service becomes the featured card, named by service and package.
      const featured = page.getByRole('article', { name: 'Pricing target Simple website' })
      await expect(featured).toHaveAttribute('data-pricing-card', 'featured')
      await expect(featured).toContainText('from €200')
      await expect(featured).toContainText('one-off · no VAT added (§19 UStG)')
      // Each service has its own monthly maintenance price, set in its Ordering tab.
      await expect(featured).toContainText('Optional maintenance from €50 a month')
      await expect(featured.getByRole('link', { name: 'Configure and order' })).toHaveAttribute(
        'href',
        `/en/services/${target.slug}/order`,
      )
      // "Included in every order" starts collapsed and opens on click.
      const included = featured.locator('[data-includes]')
      await expect(included.locator('summary')).toContainText('Included in every order')
      await expect(included.locator('summary')).toContainText('2 points')
      await expect(featured.getByText('Contact form', { exact: true })).toBeHidden()
      await included.locator('summary').click()
      await expect(featured.getByText('Contact form', { exact: true })).toBeVisible()
      await expect(page.getByRole('list', { name: 'What every price includes' })).toContainText(
        'No VAT on top (§19 UStG)',
      )

      const custom = page.getByRole('article', { name: 'Maintenance & care' })
      await expect(custom).toContainText('Monthly, by agreement')
      await expect(custom.getByRole('link', { name: 'Ask about maintenance' })).toHaveAttribute('href', '/en/contact')

      const table = page.getByRole('table')
      await expect(table.getByRole('columnheader', { name: /With maintenance plan/ })).toContainText('Recommended')
      const security = table.getByRole('row', { name: /Security fixes/ })
      await expect(security.getByRole('cell').nth(0)).toContainText('Not included')
      await expect(security.getByRole('cell').nth(1)).toContainText('Included')

      // A 19 % shop shows net prices instead.
      await shop.settings({ vatRate: '19' })
      await page.goto(`/en/services/${service.slug}`)
      await expect(featured).toContainText('one-off · plus 19% VAT')

      // On a phone the table turns into row blocks and nothing scrolls sideways.
      await page.setViewportSize({ width: 375, height: 812 })
      await expect(table).toBeHidden()
      await expect(page.locator('[data-comparison] li', { hasText: 'Hourly rate' })).toContainText('Reduced')
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow).toBeLessThanOrEqual(0)
    } finally {
      await shop.cleanup()
    }
  })

  test('uses the theme colors and fits a 375 px phone', async ({
    page,
    request,
  }) => {
    const shop = await shopFixture(request)
    try {
      await shop.settings({ orderingEnabled: true })
      const { page: service } = await contentPage(shop)
      await page.setViewportSize({ width: 375, height: 812 })
      await page.goto(`/en/services/${service.slug}`)
      await expect(offerCard(page)).toBeVisible()

      const [card, surface] = await page.evaluate(() => {
        const probe = document.createElement('div')
        probe.style.backgroundColor = 'var(--surface)'
        document.body.append(probe)
        const result = [
          getComputedStyle(document.querySelector('[data-offer="extras"]')!).backgroundColor,
          getComputedStyle(probe).backgroundColor,
        ]
        probe.remove()
        return result
      })
      expect(card).toBe(surface)

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow).toBeLessThanOrEqual(0)
      // On a phone the timeline runs vertically: each step sits below the previous one.
      const steps = page.locator('[data-timeline] > li')
      const [first, second] = [await steps.nth(0).boundingBox(), await steps.nth(1).boundingBox()]
      expect(second!.y).toBeGreaterThan(first!.y + first!.height - 1)
    } finally {
      await shop.cleanup()
    }
  })
})
