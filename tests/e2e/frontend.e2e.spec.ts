import { expect, test } from '@playwright/test'

import { heroServices } from '../../src/lib/website/hero-services.js'

test.describe('Frontend', () => {
  test('serves the German start page at / and redirects /de there', async ({ page }) => {
    await page.goto('/de')
    await expect(page).toHaveURL('/')
    await expect(page.locator('html')).toHaveAttribute('lang', 'de')
    await expect(page.locator('h1').first()).toHaveText(
      'Rheino — Software, Websites und KI für Ihr Unternehmen',
    )
  })

  test('serves the English start page', async ({ page }) => {
    await page.goto('/en')
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.locator('h1').first()).toHaveText(
      'Rheino — Software, websites and AI for your business',
    )
  })

  test('names what we do in the home page title, and gives service pages a sharing image', async ({
    page,
    request,
  }) => {
    // The title is the search result headline, so it must say more than the brand name.
    await page.goto('/')
    await expect(page).toHaveTitle('Software, Websites und KI für Ihr Unternehmen | Rheino')
    await page.goto('/en')
    await expect(page).toHaveTitle('Software, websites and AI for your business | Rheino')
    // A service without its own sharing image shows the skyline in link previews.
    const response = await request.get('/api/services', { params: { depth: 0, limit: 100 } })
    const { docs } = (await response.json()) as {
      docs: { slug: string; seo?: { image?: number | null } }[]
    }
    const service = docs.find((doc) => !doc.seo?.image)
    expect(service).toBeDefined()
    for (const route of [`/leistungen/${service!.slug}`, `/en/services/${service!.slug}`]) {
      await page.goto(route)
      await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
        'content',
        /^https?:\/\/.+\/hero\/rhine-services-share\.jpg$/,
      )
    }
  })

  test('shows every published project as a case study in CMS order, with a lightbox, on desktop and phone', async ({
    page,
    request,
  }) => {
    const response = await request.get('/api/globals/home', { params: { locale: 'en', depth: 0 } })
    expect(response.ok()).toBeTruthy()
    const { projects } = (await response.json()) as { projects: { title: string; url?: string | null }[] }
    expect(projects.length).toBeGreaterThan(0)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/en')
    const portfolio = page.locator('#portfolio')
    const list = page.getByRole('list', { name: 'Portfolio projects' })
    const last = projects[projects.length - 1].title
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 })
      await expect(list.getByRole('heading', { level: 3 })).toHaveText(projects.map(({ title }) => title))
      // The screenshot opens in full in a modal dialog; Escape closes it and focus returns.
      const enlarge = list.getByRole('button', { name: `Enlarge screenshot of ${last}` })
      await enlarge.click()
      const detail = page.getByRole('dialog', { name: `Screenshot of ${last}` })
      await expect(detail).toBeVisible()
      await expect(detail.getByRole('button', { name: 'Close' })).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(detail).toBeHidden()
      await expect(enlarge).toBeFocused()
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow).toBeLessThanOrEqual(0)
    }
    // With reduced motion nothing moves: no scroll reveals and no transform transitions (hover fades may run).
    const moving = await portfolio.evaluate((section) =>
      section
        .getAnimations({ subtree: true })
        .filter(
          (animation) =>
            !(animation instanceof CSSTransition) ||
            ['transform', 'translate', 'scale', 'rotate'].includes(animation.transitionProperty),
        ).length,
    )
    expect(moving).toBe(0)
    // Live projects link out in a new tab, without access to this page.
    for (const { title, url } of projects) {
      const link = list.getByRole('link', { name: `Visit website – ${title}, opens in a new tab` })
      if (!url) {
        await expect(link).toHaveCount(0)
        continue
      }
      await expect(link).toHaveAttribute('href', new URL(url).href)
      await expect(link).toHaveAttribute('target', '_blank')
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    }
  })

  test('offers six services as localized links on a reduced-motion phone', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    for (const locale of ['de', 'en']) {
      const prefix = locale === 'de' ? '' : '/en'
      const services = locale === 'de' ? '/leistungen' : '/en/services'
      const response = await request.get('/api/services', {
        params: { locale, depth: 0, sort: 'sortOrder', limit: 50 },
      })
      expect(response.ok()).toBeTruthy()
      const { docs: all } = (await response.json()) as {
        docs: { title: string; slug: string; showInHero?: boolean | null }[]
      }
      const docs = heroServices(all)
      expect(docs.length).toBeLessThan(all.length)
      await page.goto(`${prefix}/`)
      const hero = page.locator('[data-home-hero]')
      const links = hero.getByRole('navigation').getByRole('link')
      await expect(links).toHaveText(docs.map(({ title }) => title))
      expect(
        await links.evaluateAll((items) => items.map((item) => item.getAttribute('href'))),
      ).toEqual(docs.map(({ slug }) => `${services}/${slug}`))
      await expect(hero.locator('img')).toBeVisible()
      await expect(hero.locator('video')).toBeHidden()
      await expect(hero.locator('video')).not.toHaveAttribute('src')
      await expect(
        page.getByRole('heading', {
          name: locale === 'de' ? 'Was wir für Sie tun' : 'What we do for you',
        }),
      ).toHaveCount(0)
      await expect(
        page.getByRole('button', {
          name: locale === 'de' ? 'Animation pausieren' : 'Pause animation',
        }),
      ).toBeHidden()
      expect(
        await hero.evaluate((section) => section.getAnimations({ subtree: true }).length),
      ).toBe(0)
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true)
    }
  })

  test('pauses the moving connections and opens a service directly from the map', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('/en')
    const hero = page.locator('[data-home-hero]')
    const video = hero.locator('video')
    const states = () =>
      hero.evaluate((el) => el.getAnimations({ subtree: true }).map((a) => a.playState))
    await expect.poll(states).toContain('running')
    await expect(video).toBeVisible()
    await expect(video).toHaveJSProperty('paused', false)
    await hero.getByRole('button', { name: 'Pause animation' }).click()
    await expect.poll(states).toContain('paused')
    expect(await states()).not.toContain('running')
    await expect(video).toHaveJSProperty('paused', true)
    await hero.getByRole('button', { name: 'Play animation' }).click()
    await expect.poll(states).toContain('running')
    await expect(video).toHaveJSProperty('paused', false)
    await hero.getByRole('link', { name: 'Websites', exact: true }).click()
    await expect(page).toHaveURL('/en/services/websites')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Websites')
  })

  test('plays the rain loop with the matching landscape crop', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto('/')
    const video = page.locator('[data-home-hero] video')
    await expect(video).toHaveAttribute('src', '/hero/rhine-rain-phone.mp4')
    await expect(video).toBeVisible()
    await expect(video).toHaveJSProperty('loop', true)
    await expect(video).toHaveJSProperty('duration', 6)
    await video.evaluate((element) => {
      ;(element as HTMLVideoElement).currentTime = 5.85
    })
    await expect
      .poll(() => video.evaluate((element) => (element as HTMLVideoElement).currentTime))
      .toBeLessThan(2)

    await page.setViewportSize({ width: 1280, height: 820 })
    await expect(video).toHaveAttribute('src', '/hero/rhine-rain-wide.mp4')
    await expect(video).toBeVisible()
    await expect(video).toHaveJSProperty('paused', false)
  })

  test('fits the German service labels on single lines without overlaps', async ({ page }) => {
    await page.goto('/')
    const links = page.locator('[data-home-hero] nav a')
    await expect(links.first()).toBeVisible()
    for (const width of [320, 375, 430, 639, 640, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      const issues = await links.evaluateAll((items) => {
        const boxes = items.map((item) => item.getBoundingClientRect())
        return items.flatMap((item, index) => {
          const label = item.lastElementChild!
          const range = document.createRange()
          range.selectNodeContents(label)
          const box = boxes[index]
          const text = range.getBoundingClientRect()
          const overlaps = boxes.some(
            (other, i) =>
              i !== index &&
              box.left < other.right &&
              box.right > other.left &&
              box.top < other.bottom &&
              box.bottom > other.top,
          )
          const fits =
            range.getClientRects().length === 1 &&
            text.left >= box.left &&
            text.right <= box.right &&
            box.left >= 0 &&
            box.right <= document.documentElement.clientWidth
          return fits && !overlaps ? [] : [label.textContent]
        })
      })
      expect(issues, `Service layout at ${width}px`).toEqual([])
    }
  })

  test('animates each knot only along its connector', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('/')
    const nodes = page.locator('[data-home-hero] li[data-slot]')
    await expect(nodes).toHaveCount(6)
    const knotsOnly = () =>
      nodes.evaluateAll((items) =>
        items.every((node) => {
          const connector = node.querySelector('defs path')!
          const knot = node.querySelector('[data-knot]')!
          const animations = node.getAnimations({ subtree: true })
          return (
            knot.getAttribute('href') === `#${connector.id}` &&
            animations.length === 1 &&
            (animations[0].effect as KeyframeEffect).target === knot &&
            animations[0].playState === 'running'
          )
        }),
      )
    for (const width of [375, 1280]) {
      await page.setViewportSize({ width, height: 860 })
      await expect.poll(knotsOnly).toBe(true)
    }
  })

  test('connects the wordmark to the facing edge centers in both languages', async ({ page }) => {
    for (const locale of ['/', '/en']) {
      await page.goto(`${locale}`)
      const hero = page.locator('[data-home-hero]')
      await expect(hero.locator('li[data-slot]')).toHaveCount(6)
      for (const width of [320, 375, 639, 640, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        await expect
          .poll(
            () =>
              hero.evaluate((section, phone) => {
                const word = section.querySelector('#hero-title span')!.getBoundingClientRect()
                const map = section.querySelector('nav')!.getBoundingClientRect()
                const nodes = [...section.querySelectorAll<HTMLElement>('li[data-slot]')]
                const buttons = nodes.map((node) =>
                  node.querySelector('a')!.getBoundingClientRect(),
                )
                return nodes.flatMap((node, index) => {
                  const svg = node.querySelector('svg')!
                  const path = svg.querySelector<SVGPathElement>('defs path')!
                  if (!path.getAttribute('d')) return ['missing curve']
                  const box = buttons[index]
                  const label = node.querySelector('a')!.textContent
                  // Phones stack the buttons in the middle: the top three are entered from the left,
                  // the bottom three from the right. Wider screens enter the side buttons from the
                  // side facing the name and the others from above or below.
                  if (phone && Math.abs(box.left + box.width / 2 - (map.left + map.width / 2)) > 1)
                    return [`${label}: not centered`]
                  const onLeft = box.left + box.width / 2 < word.left + word.width / 2
                  const edge = phone
                    ? index < 3
                      ? 'left'
                      : 'right'
                    : index === 2 || index === 3
                      ? onLeft
                        ? 'right'
                        : 'left'
                      : index < 2
                        ? 'bottom'
                        : 'top'
                  const side = edge === 'left' || edge === 'right'
                  const x =
                    edge === 'left'
                      ? box.left + 0.5
                      : edge === 'right'
                        ? box.right - 0.5
                        : box.left + box.width / 2
                  const y =
                    edge === 'top'
                      ? box.top + 0.5
                      : edge === 'bottom'
                        ? box.bottom - 0.5
                        : box.top + box.height / 2
                  const length = path.getTotalLength()
                  const point = (distance: number) =>
                    path.getPointAtLength(distance).matrixTransform(svg.getScreenCTM()!)
                  const start = point(0)
                  const end = point(length)
                  const before = point(length - 1)
                  if (
                    Math.abs(start.y - (word.top + word.height / 2)) > 1 ||
                    Math.min(Math.abs(start.x - word.left), Math.abs(start.x - word.right)) >
                      word.width * 0.12
                  )
                    return [`${label}: detached from name`]
                  if (
                    Math.hypot(end.x - x, end.y - y) > 0.8 ||
                    Math.abs(side ? end.y - before.y : end.x - before.x) > 0.15
                  )
                    return [`${label}: missed edge midpoint or approach angle`]

                  for (let d = 0; d < length - 1; d += 3) {
                    const p = point(d)
                    if (
                      buttons.some((b) => {
                        const r = b.height / 2
                        const axisX = Math.max(b.left + r, Math.min(b.right - r, p.x))
                        return Math.hypot(p.x - axisX, p.y - b.top - r) < r - 1
                      })
                    )
                      return [`${label}: crossed a button`]
                  }
                  return []
                })
              }, width < 640),
            { message: `Connector geometry on ${locale} at ${width}px` },
          )
          .toEqual([])
      }
    }
  })

  test('shows the Rheino logo in the navbar and as the favicon', async ({ page, request }) => {
    await page.goto('/en')
    const home = page.getByRole('banner').getByRole('link', { name: 'Go to the home page' })
    await expect(home.getByRole('img', { name: 'Rheino' })).toBeVisible()
    const icon = await page.locator('link[rel="icon"]').getAttribute('href')
    const response = await request.get(`${icon}`)
    expect(response.headers()['content-type']).toContain('image/svg+xml')
  })

  test('lets the navbar fade into the hero until the page scrolls', async ({ page }) => {
    const clear = 'rgba(0, 0, 0, 0)'
    const header = page.locator('[data-site-header]')
    await page.goto('/')
    // The landscape starts at the top of the window, behind the clear bar.
    expect((await page.locator('[data-home-hero] img').boundingBox())?.y).toBe(0)
    await expect(header).toHaveCSS('background-color', clear)
    await page.evaluate(() => scrollTo(0, 400))
    await expect(header).not.toHaveCSS('background-color', clear)
    await page.evaluate(() => scrollTo(0, 0))
    await expect(header).toHaveCSS('background-color', clear)
    // Service detail pages and the services overview use the landscape band.
    await page.goto('/en/services/websites')
    expect((await page.locator('[data-page-band] img').boundingBox())?.y).toBe(0)
    await expect(header).toHaveCSS('background-color', clear)
    await page.goto('/en/services')
    await expect(page.locator('[data-page-band]')).toHaveCount(1)
    await expect(header).toHaveCSS('background-color', clear)
    // Legal pages have no band and keep the frosted bar.
    await page.goto('/en/impressum')
    await expect(page.locator('[data-page-band]')).toHaveCount(0)
    await expect(header).not.toHaveCSS('background-color', clear)
  })

  test('describes the FAQ page for search engines and slides its answers open and shut', async ({
    page,
  }) => {
    await page.goto('/en/faq')
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /^https?:\/\//)
    const schemas = (await page.locator('script[type="application/ld+json"]').allTextContents()).map(
      (text) => JSON.parse(text) as { '@graph'?: { '@type': string; mainEntity?: { url: string }[] }[] },
    )
    const graph = schemas.flatMap((schema) => schema['@graph'] ?? [])
    expect(graph.map((node) => node['@type'])).toEqual(
      expect.arrayContaining(['FAQPage', 'BreadcrumbList', 'WebSite', 'Organization']),
    )
    // Every answer has its own link, and the topic list jumps to each topic.
    const questions = page.locator('details[id]')
    const first = questions.first()
    const id = await first.getAttribute('id')
    const faqPage = graph.find((node) => node['@type'] === 'FAQPage')!
    expect(faqPage.mainEntity?.[0]?.url).toMatch(new RegExp(`/en/faq#${id}$`))
    await expect(page.getByRole('navigation', { name: 'Topics' }).getByRole('link').first()).toHaveAttribute(
      'href',
      /^#section-\d+$/,
    )

    // A click slides the answer open; a second click turns the icon back at once and closes it.
    const panel = first.locator('[data-collapsible-panel]')
    await first.locator('summary').click()
    await expect(first).toHaveAttribute('open', '')
    await expect.poll(() => panel.evaluate((element) => element.getAnimations().length)).toBe(0)
    await expect(panel).toBeVisible()
    await first.locator('summary').click()
    await expect(first).toHaveAttribute('data-state', 'closed')
    await expect(first).not.toHaveAttribute('open')
    await expect(panel).toBeHidden()

    // A link to a question opens that answer.
    const third = await questions.nth(2).getAttribute('id')
    await page.goto(`/en/faq#${third}`)
    await expect(page.locator(`details#${third}`)).toHaveAttribute('open', '')
    await expect(page.locator('details[open]')).toHaveCount(1)
  })

  test('explains each step of the process with your part, our part and what you get', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/en/how-it-works')
    await expect(page.locator('h1')).toHaveText('How we work')
    const steps = page.locator('[data-process-steps] > ol > li')
    await expect(steps).toHaveCount(7)
    await expect(steps.first()).toContainText('Step 1 of 7')
    await expect(steps.first().locator('[data-step-part]')).toHaveCount(3)
    await expect(steps.first().locator('[data-step-part="result"]')).toContainText('You get')

    // The overview on wide screens jumps to a step, which lands just below the navbar.
    const overview = page.getByRole('navigation', { name: 'All steps at a glance' })
    await overview.getByRole('link').nth(4).click()
    await expect(page).toHaveURL(/#section-\d+-step-5$/)
    await expect
      .poll(() => steps.nth(4).evaluate((element) => Math.round(element.getBoundingClientRect().top)))
      .toBeGreaterThanOrEqual(64)
    expect(await steps.nth(4).evaluate((element) => element.getBoundingClientRect().top)).toBeLessThan(120)

    // The page's process questions are published as FAQ data.
    const schemas = (await page.locator('script[type="application/ld+json"]').allTextContents()).map(
      (text) => JSON.parse(text) as { '@type'?: string; mainEntity?: unknown[] },
    )
    expect(schemas.find((schema) => schema['@type'] === 'FAQPage')?.mainEntity).toHaveLength(8)

    // Phones get the cards alone, without sideways scrolling.
    await page.setViewportSize({ width: 375, height: 812 })
    await expect(overview).toBeHidden()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0)
  })
})
