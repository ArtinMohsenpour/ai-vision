import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

import { getLocalTestPayload } from '../helpers/seedUser'

test('shows the service title centred with its highlights and no animated map', async ({
  page,
}) => {
  const payload = await getLocalTestPayload()
  const labels = [
    'Fast loading',
    'Responsive design',
    'Editing from a content management tool',
    'Built with accessibility in mind',
    'Privacy-friendly analytics',
    'Visibility in local search',
    'Available in multiple languages',
    'Room to grow',
  ]
  const image = await payload.create({
    collection: 'media',
    data: { alt: 'Browser window illustration' },
    filePath: fileURLToPath(
      new URL(
        '../../src/migrations/assets/service-highlights/rheino-highlight-fast-loading.webp',
        import.meta.url,
      ),
    ),
  })
  let serviceId: number | undefined

  try {
    const service = await payload.create({
      collection: 'services',
      data: {
        slug: `service-hero-${randomUUID()}`,
        title: 'A longer service page title',
        summary: 'Lead paragraph under the service title.',
        sortOrder: 999,
        heroFeatures: labels.map((label, index) => ({
          label,
          image: index < 3 ? image.id : undefined,
        })),
        _status: 'published',
      },
    })
    serviceId = service.id
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto(`/en/services/${service.slug}`)
    const hero = page.locator('[data-service-hero]')
    await expect(hero.getByRole('heading', { level: 1 })).toHaveText(service.title)
    await expect(hero.getByText(service.summary)).toBeVisible()
    const highlights = hero.getByRole('list', { name: 'Service features' }).getByRole('listitem')
    await expect(highlights).toHaveText(labels)
    await expect(highlights.locator('video')).toHaveCount(0)
    const illustration = highlights.first().locator('img')
    await expect(illustration).toHaveAttribute('alt', '')
    await expect
      .poll(() => illustration.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0)
    await expect(highlights.nth(3).locator('img, svg')).toHaveCount(0)

    // The home page's animated map and its pause button stay on Home.
    await expect(hero.locator('svg defs path')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Pause animation' })).toHaveCount(0)

    for (const [width, perRow] of [
      [320, 2],
      [1440, 4],
    ] as const) {
      await page.setViewportSize({ width, height: 900 })
      const layout = await hero.evaluate((section) => {
        const heading = section.querySelector('h1')!.getBoundingClientRect()
        const cards = [...section.querySelectorAll('li')].map((card) =>
          card.getBoundingClientRect(),
        )
        const labelsCentredOnArtwork = [...section.querySelectorAll('li img')].every((image) => {
          const artwork = image.getBoundingClientRect()
          const label = image.nextElementSibling!
          const bounds = label.getBoundingClientRect()
          return (
            bounds.height <= artwork.height &&
            Math.abs(bounds.x + bounds.width / 2 - artwork.x - artwork.width / 2) < 1 &&
            Math.abs(bounds.y + bounds.height / 2 - artwork.y - artwork.height / 2) < 1 &&
            getComputedStyle(label).textAlign === 'center'
          )
        })
        return {
          centred: Math.abs(heading.left + heading.width / 2 - window.innerWidth / 2) < 2,
          inside: cards.every((card) => card.left >= 0 && card.right <= window.innerWidth),
          firstRow: cards.filter((card) => Math.abs(card.top - cards[0].top) < 1).length,
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          labelsCentredOnArtwork,
        }
      })
      expect(layout, `Heading layout at ${width}px`).toEqual({
        centred: true,
        inside: true,
        firstRow: perRow,
        overflow: 0,
        labelsCentredOnArtwork: true,
      })
    }
  } finally {
    if (serviceId !== undefined) await payload.delete({ collection: 'services', id: serviceId })
    await payload.delete({ collection: 'media', id: image.id })
  }
})

test('plays a Websites highlight only while hovered with motion enabled', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/en/services/websites')
  const cards = page.getByRole('list', { name: 'Service features' }).getByRole('listitem')
  const videos = cards.locator('video')
  await expect(videos).toHaveCount(6)
  await expect(cards.locator('video[src]')).toHaveCount(0)

  const card = cards.filter({ hasText: 'Fast to load' })
  const video = card.locator('video')
  await card.hover()
  await expect(video).toHaveAttribute('data-playing', 'true')
  await expect(video).toHaveJSProperty('duration', 4)
  await expect(video).toHaveJSProperty('muted', true)
  await expect(video).toHaveJSProperty('loop', true)
  await expect(card.locator('img')).toBeHidden()
  await expect(cards.locator('video[src]')).toHaveCount(1)

  await video.evaluate((clip: HTMLVideoElement) => {
    clip.currentTime = 3.9
  })
  await expect
    .poll(() => video.evaluate((clip: HTMLVideoElement) => clip.currentTime))
    .toBeLessThan(1)

  await page.mouse.move(0, 0)
  await expect(video).toHaveJSProperty('paused', true)
  await expect(video).toHaveJSProperty('currentTime', 0)
  await expect(card.locator('img')).toBeVisible()

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await cards.nth(1).hover()
  await expect(cards.locator('video[src]')).toHaveCount(1)
  await expect(cards.nth(1).locator('img')).toBeVisible()
})

const serviceLoops = [
  {
    pageName: 'E-Rechnung KI',
    route: '/en/services/e-rechnung-ki',
    features: [
      ['Read XRechnung and ZUGFeRD', 'e-invoice-read'],
      ['Validate e-invoices', 'e-invoice-validate'],
      ['Extract data from PDFs and scans', 'e-invoice-extract'],
      ['Create XML and ZUGFeRD PDFs', 'e-invoice-generate'],
      ['Review and approve as a team', 'e-invoice-approve'],
      ['Website integration or standalone app', 'e-invoice-integrate'],
    ],
  },
  {
    pageName: 'Online Shop',
    route: '/en/services/online-shop',
    features: [
      ['Product colors and sizes', 'shop-product-variants'],
      ['Guest checkout', 'shop-guest-checkout'],
      ['Card and wallet payments', 'shop-card-wallet'],
      ['Manage your stock', 'shop-stock-control'],
      ['Cookie-free Umami stats', 'shop-umami-stats'],
      ['Optional hosting in Germany', 'shop-german-hosting'],
    ],
  },
  {
    pageName: 'AI Starter Package',
    route: '/en/services/ki-einstieg',
    features: [
      ['Workshop on how you work', 'technical-seo-review'],
      ['Up to three AI uses that fit', 'ai-search-visibility'],
      ['Training for your team', 'documented-workflows'],
      ['Clear AI rules', 'e-invoice-approve'],
      ['A plan with costs', 'map-listings'],
      ['Documents in German and English', 'own-information'],
    ],
  },
  {
    pageName: 'AI Chat Assistants',
    route: '/en/services/ki-chat-assistenten',
    features: [
      ['Available around the clock', 'chat-around-the-clock'],
      ['Chat on your website', 'answers-real-questions'],
      ['Answers from your own information', 'own-information'],
      ['Appointment booking', 'appointment-booking'],
      ['Stores only what is needed', 'privacy-friendly'],
      ['Hands off to your team', 'team-handoff'],
    ],
  },
  {
    pageName: 'AI Automation with n8n',
    route: '/en/services/ki-automatisierung',
    features: [
      ['Less repetitive work', 'less-repetitive-work'],
      ['Connects your existing tools', 'connects-tools'],
      ['Automated data transfers', 'data-transfers'],
      ['Invoice workflows', 'invoice-workflows'],
      ['Self-hosting available', 'self-hosting'],
      ['Documented workflows', 'documented-workflows'],
    ],
  },
  {
    pageName: 'Apps',
    route: '/en/services/software-und-apps',
    features: [
      ['Custom web apps', 'custom-web-apps'],
      ['Internal tools', 'internal-tools'],
      ['Integrations', 'integrations'],
      ['Clear project scope', 'clear-project-scope'],
      ['Delivery in stages', 'delivery-in-stages'],
      ['Maintenance after launch', 'maintenance-after-launch'],
    ],
  },
]

test('shows six e-invoicing highlights and replaces SEO in the public catalog', async ({ page, request }) => {
  for (const [services, title, highlightLabel] of [
    ['/leistungen', 'E-Rechnung KI', 'Leistungsmerkmale'],
    ['/en/services', 'AI e-invoicing', 'Service features'],
  ]) {
    const english = services === '/en/services'
    const url = `${services}/e-rechnung-ki`
    await page.goto(url)
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
    const highlights = page.getByRole('list', { name: highlightLabel }).getByRole('listitem')
    await expect(highlights).toHaveCount(6)
    await expect(highlights.locator('img')).toHaveCount(6)
    const offer = page.locator('[data-offer="extras"]')
    await expect(offer).toContainText(english ? 'E-invoicing app' : 'E-Rechnungssoftware')
    await expect(offer).toContainText(english ? 'Team approvals' : 'Teamfreigaben')
    for (const suffix of ['', '/order', '/quote']) {
      expect((await request.get(`${services}/seo-und-ki-suche${suffix}`)).status()).toBe(404)
    }

    await page.goto(services)
    await expect(page.locator(`[data-service-cards] a[href="${url}"]`)).toHaveCount(1)
    await expect(page.locator(`footer a[href="${url}"]`)).toBeVisible()
    await expect(page.locator('a[href*="/seo-und-ki-suche"]')).toHaveCount(0)
  }
  const sitemap = await (await request.get('/sitemap.xml')).text()
  expect(sitemap).toContain('/leistungen/e-rechnung-ki')
  expect(sitemap).toContain('/en/services/e-rechnung-ki')
  expect(sitemap).not.toContain('seo-und-ki-suche')
})

for (const { pageName, route, features } of serviceLoops) {
  test(`plays all six ${pageName} loops on hover and keeps their posters on touch`, async ({
    browser,
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto(route)
    const cards = page.getByRole('list', { name: 'Service features' }).getByRole('listitem')
    await expect(cards.locator('video')).toHaveCount(features.length)
    await expect(cards.locator('video[data-playing]')).toHaveCount(0)
    await cards.first().scrollIntoViewIfNeeded()
    await expect
      .poll(() =>
        cards
          .first()
          .locator('video')
          .evaluate((clip: HTMLVideoElement) => clip.readyState),
      )
      .toBeGreaterThan(0)
    await expect(cards.first().locator('img')).toBeVisible()

    for (const [label, filename] of features) {
      const card = cards.filter({ hasText: label })
      const video = card.locator('video')
      const poster = card.locator('img')
      await card.hover()
      await expect(video).toHaveAttribute('data-playing', 'true')
      await expect(video).toHaveAttribute(
        'src',
        `/service-highlights/rheino-highlight-${filename}.mp4`,
      )
      await expect(video).toHaveJSProperty('duration', pageName === 'Apps' ? 6 : filename === 'privacy-friendly' ? 4 : 3)
      await expect(video).toHaveJSProperty('playsInline', true)
      await expect(video).toHaveJSProperty('loop', true)
      await expect(poster).toBeHidden()
      await page.mouse.move(0, 0)
      await expect(video).toHaveJSProperty('currentTime', 0)
      await expect(poster).toBeVisible()
    }

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await cards.first().hover()
    await expect(cards.locator('video[data-playing]')).toHaveCount(0)
    await expect(cards.first().locator('img')).toBeVisible()

    const phone = await browser.newContext({
      hasTouch: true,
      isMobile: true,
      viewport: { width: 390, height: 844 },
    })
    try {
      const mobile = await phone.newPage()
      await mobile.goto(new URL(route, page.url()).href)
      const mobileCards = mobile
        .getByRole('list', { name: 'Service features' })
        .getByRole('listitem')
      await mobileCards.first().tap()
      await expect(mobileCards.first().locator('img')).toBeVisible()
      await expect(mobileCards.locator('video[src]')).toHaveCount(0)
      await expect(mobileCards.getByRole('button')).toHaveCount(0)
    } finally {
      await phone.close()
    }
  })
}
