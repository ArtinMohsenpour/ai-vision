import { expect, test } from '@playwright/test'

import { login } from '../helpers/login'
import { getLocalTestPayload, seedTestUser } from '../helpers/seedUser'

test('shows the statistics page to the admin only', async ({ page, baseURL }) => {
  test.setTimeout(60_000)
  page.setDefaultTimeout(10_000)
  // Wide enough for Payload to keep the sidebar open.
  await page.setViewportSize({ width: 1600, height: 1000 })
  // Payload does not protect custom admin views: the page has to send visitors to the login itself.
  await page.goto('/admin/statistics')
  await expect(page).toHaveURL((url) => url.pathname === '/admin/login')

  const payload = await getLocalTestPayload()
  const admin = await seedTestUser(payload)
  try {
    await login({ page, user: admin, serverURL: baseURL })
    await page.locator('#nav-statistics').click()
    await expect(page.getByRole('heading', { level: 1, name: 'Statistics' })).toBeVisible()
    await expect(page.locator('#nav-statistics')).toHaveAttribute('aria-current', 'page')
    await expect(page.locator('.statistics table tbody tr')).toHaveCount(12)

    await expect(page.getByRole('link', { name: /Open Umami/ })).toHaveAttribute(
      'href',
      /^https:\/\//,
    )

    // Phone width: the table scrolls inside its card, never the whole page.
    await page.setViewportSize({ width: 375, height: 812 })
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(375)

    // A number opens the list with the same filter.
    await page.getByRole('link', { name: /Bills waiting for payment/ }).click()
    await expect(page).toHaveURL((url) => url.pathname === '/admin/collections/bills')
    await expect(page.locator('.collection-list')).toBeVisible()
  } finally {
    await payload.delete({ collection: 'users', id: admin.id })
    await payload.destroy()
  }
})
