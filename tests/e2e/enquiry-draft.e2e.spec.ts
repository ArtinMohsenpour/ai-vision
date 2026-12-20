import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'

import { login } from '../helpers/login'
import { getLocalTestPayload, seedTestUser } from '../helpers/seedUser'

test('the admin sees the AI draft of an enquiry and inserts it into the reply', async ({ page }) => {
  test.setTimeout(90_000)
  const payload = await getLocalTestPayload()
  const id = randomUUID().slice(0, 8)
  const email = `draft-e2e-${id}@example.test`
  const admin = await seedTestUser(payload)
  const submission = await payload.create({
    collection: 'form-submissions',
    data: {
      name: `Draft test ${id}`,
      email,
      topic: 'project',
      message: 'Wir brauchen eine neue Website für unser Café.',
      locale: 'de',
      status: 'new',
    },
    overrideAccess: true,
  })
  await payload.create({
    collection: 'enquiry-drafts',
    data: {
      enquiryCollection: 'form-submissions',
      enquiryId: submission.id,
      status: 'ready',
      requestId: randomUUID(),
      category: 'websites',
      urgency: 'urgent',
      summary: 'Neue Website für ein Café',
      draft: 'Guten Tag,\n\nvielen Dank für Ihre Anfrage zur Website.',
    },
    overrideAccess: true,
  })
  try {
    await page.setViewportSize({ width: 390, height: 844 })
    await login({ page, user: admin })
    await page.goto(`/admin/collections/form-submissions/${submission.id}`)
    const box = page.locator('.enquiry-draft')
    await expect(box.getByText('AI draft (only you see this)')).toBeVisible()
    await expect(box.getByText('Neue Website für ein Café')).toBeVisible()
    await expect(box.getByText('Urgent')).toBeVisible()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true)

    await page.getByRole('button', { name: 'Insert AI draft' }).click()
    const editor = page.locator('.rich-text-lexical [contenteditable="true"]').first()
    await expect(editor).toContainText('vielen Dank für Ihre Anfrage zur Website.')
    await expect(editor.locator('p')).toHaveCount(2)
  } finally {
    await payload.delete({ collection: 'form-submissions', id: submission.id, overrideAccess: true })
    await payload.delete({ collection: 'users', id: admin.id, overrideAccess: true })
  }
})
