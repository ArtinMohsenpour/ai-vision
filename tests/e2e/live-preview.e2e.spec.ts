import { randomUUID } from 'node:crypto'
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

import type { Service } from '../../src/payload-types.js'
import { homeVersionsSnapshot } from '../helpers/home-versions'
import { login } from '../helpers/login'
import { getLocalTestPayload, seedTestUser } from '../helpers/seedUser'

/**
 * Live preview for Home and service pages (src/lib/preview.ts): the admin edits, the draft
 * autosaves, and the preview beside the form shows the change a few seconds later. Visitors keep
 * seeing the published page and cannot open a preview.
 */
test.describe('Live preview', () => {
  test.describe.configure({ mode: 'serial' })
  test.setTimeout(90_000)

  let payload: Awaited<ReturnType<typeof getLocalTestPayload>>
  let admin: Awaited<ReturnType<typeof seedTestUser>>
  let api: APIRequestContext
  let headers: Record<string, string>
  let service: Service

  // Through the admin REST API, so the running site's cache hooks see the service come and go.
  test.beforeAll(async ({ playwright }) => {
    payload = await getLocalTestPayload()
    admin = await seedTestUser(payload)
    api = await playwright.request.newContext({ baseURL: test.info().project.use.baseURL })
    const login = await api.post('/api/users/login', {
      data: { email: admin.email, password: admin.password },
    })
    expect(login.ok()).toBe(true)
    headers = { Authorization: `JWT ${(await login.json()).token as string}` }
    const created = await api.post('/api/services?locale=de&depth=0', {
      headers,
      data: {
        slug: `e2e-preview-${randomUUID().slice(0, 8)}`,
        sortOrder: 999,
        title: 'Vorschau-Testleistung',
        summary: 'Eine Leistung für den Vorschau-Test.',
        _status: 'published',
      },
    })
    expect(created.ok()).toBe(true)
    service = (await created.json()).doc as Service
    const english = await api.patch(`/api/services/${service.id}?locale=en&depth=0`, {
      headers,
      data: {
        title: 'Preview test service',
        summary: 'A service for the preview test.',
        _status: 'published',
      },
    })
    expect(english.ok()).toBe(true)
  })

  test.afterAll(async () => {
    try {
      if (service) await api.delete(`/api/services/${service.id}`, { headers })
      await api?.dispose()
      if (admin) await payload.delete({ collection: 'users', id: admin.id })
    } finally {
      await payload.destroy()
    }
  })

  // Payload remembers per user whether the preview was open, so open it only when it is closed.
  const openLivePreview = async (page: Page) => {
    const toggle = page.locator('#live-preview-toggler')
    await expect(toggle).toBeVisible()
    if ((await toggle.getAttribute('aria-label')) === 'Live Preview') await toggle.click()
    await expect(toggle).toHaveAttribute('aria-label', 'Exit Live Preview')
    await expect(page.locator('.live-preview-window')).toBeVisible()
    return page.frameLocator('.live-preview-window iframe')
  }

  test('a visitor cannot open a preview and gets 404', async ({ request }) => {
    for (const path of [
      '/preview/home',
      '/en/preview/home',
      `/preview/services/${service.id}`,
      `/en/preview/services/${service.id}`,
    ]) {
      const response = await request.get(path)
      expect(response.status(), path).toBe(404)
      expect(await response.text()).not.toContain('Vorschau-Testleistung')
    }
  })

  test('the Home preview follows the form while visitors keep the published Home', async ({
    page,
    browser,
  }) => {
    const snapshot = await homeVersionsSnapshot(payload)
    const published = await payload.findGlobal({ slug: 'home', locale: 'de', depth: 0 })
    const draftTitle = `Vorschau-Titel ${randomUUID().slice(0, 6)}`
    try {
      await login({ page, user: admin })
      await page.goto('/admin/globals/home?locale=de')
      const preview = await openLivePreview(page)
      await expect(preview.locator('[data-preview-banner]')).toHaveText(
        'Vorschau – nicht veröffentlicht',
      )
      await expect(preview.locator('h1#hero-title')).toContainText(published.title ?? '')

      await page.locator('#field-title').fill(draftTitle)
      // Autosave after about 2 s, then the preview re-renders from the saved draft.
      await expect(preview.locator('h1#hero-title')).toContainText(draftTitle, { timeout: 15_000 })

      // Visitors still get the published page, and no preview.
      const visitor = await browser.newContext()
      try {
        const home = await visitor.request.get('/')
        expect(home.status()).toBe(200)
        expect(await home.text()).not.toContain(draftTitle)
        expect((await visitor.request.get('/preview/home')).status()).toBe(404)
      } finally {
        await visitor.close()
      }
    } finally {
      await page.close()
      await snapshot.restore()
    }
    expect(
      (await payload.findGlobal({ slug: 'home', locale: 'de', draft: true, depth: 0 })).title,
    ).toBe(published.title)
  })

  test('an English service preview follows the form while visitors keep the published page', async ({
    page,
    browser,
  }) => {
    const draftTitle = `Preview draft ${randomUUID().slice(0, 6)}`
    await login({ page, user: admin })
    await page.goto(`/admin/collections/services/${service.id}?locale=en`)
    const preview = await openLivePreview(page)
    await expect(preview.locator('[data-preview-banner]')).toHaveText('Preview – not published')
    await expect(preview.locator('h1#service-hero-title')).toHaveText('Preview test service')

    await page.locator('#field-title').fill(draftTitle)
    await expect(preview.locator('h1#service-hero-title')).toHaveText(draftTitle, {
      timeout: 15_000,
    })

    const visitor = await browser.newContext()
    try {
      const response = await visitor.request.get(`/en/services/${service.slug}`)
      expect(response.status()).toBe(200)
      const html = await response.text()
      expect(html).toContain('Preview test service')
      expect(html).not.toContain(draftTitle)
    } finally {
      await visitor.close()
    }

    // The German preview shows the German draft (the English edit stays in English).
    await page.goto(`/admin/collections/services/${service.id}?locale=de`)
    const german = await openLivePreview(page)
    await expect(german.locator('h1#service-hero-title')).toHaveText('Vorschau-Testleistung')
  })

  test('the editor and its preview fit a phone without sideways scrolling', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await login({ page, user: admin })
    await page.goto(`/admin/collections/services/${service.id}?locale=en`)
    const preview = await openLivePreview(page)
    await expect(preview.locator('h1#service-hero-title')).toBeVisible()
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
    // The preview page itself fits the phone too.
    const frameOverflow = await preview
      .locator('html')
      .evaluate((html) => html.scrollWidth - html.clientWidth)
    expect(frameOverflow).toBeLessThanOrEqual(0)

    // The draft banner stays readable above the Home hero, which starts behind the navbar.
    await page.goto('/en/preview/home')
    const banner = page.locator('[data-preview-banner]')
    await expect(banner).toBeVisible()
    const onTop = await banner.evaluate((element) => {
      const box = element.getBoundingClientRect()
      return element.contains(
        document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2),
      )
    })
    expect(onTop).toBe(true)
  })
})
