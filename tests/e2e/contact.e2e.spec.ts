import { readdir, readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'

import { login } from '../helpers/login'
import { getLocalTestPayload, seedTestUser } from '../helpers/seedUser'

test('the contact page shows four channels and validates the form on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/en/contact')
  const details = page.getByRole('region', { name: 'Contact details' })
  await expect(details.getByRole('term')).toHaveCount(4)
  for (const label of ['Email', 'WhatsApp', 'Telegram', 'Office address'])
    await expect(details.getByText(label, { exact: true })).toBeVisible()
  await expect(details.getByText('we don’t take phone calls')).toBeVisible()
  await expect(page.locator('a[href^="tel:"]')).toHaveCount(0)
  await expect(
    page.getByText('Contact details and the enquiry form will be added here.'),
  ).toHaveCount(0)

  const form = page.getByRole('region', { name: 'Send us a message' })
  await form.getByRole('button').click()
  await expect(form.getByLabel('Full name')).toBeFocused()
  await expect(form.getByRole('link', { name: 'Privacy policy' })).toHaveAttribute(
    'href',
    '/en/privacy',
  )
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )

  await page.goto('/kontakt')
  await expect(page.getByRole('heading', { name: 'Kontaktdaten' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Schreiben Sie uns' })).toBeVisible()
})

test('saves an enquiry and lets the CMS reply to the original sender', async ({
  page,
  baseURL,
  request,
}) => {
  test.setTimeout(90_000)
  const payload = await getLocalTestPayload()
  const id = randomUUID()
  const email = `contact-${id}@example.test`
  const name = `Contact test ${id.slice(0, 8)}`
  const message = 'I would like to discuss a new website for my studio.'
  const reply = 'Thanks for your enquiry. Are you available next week for a call?'
  const outbox = process.env.CONTACT_REPLY_TEST_OUTBOX
  const admin = await seedTestUser(payload)
  try {
    await page.goto('/en/contact')
    await page.waitForLoadState('networkidle')
    await page.getByLabel('Full name').fill(name)
    await page.getByLabel('Email address').fill(email)
    await page.getByRole('textbox', { name: /^Company/ }).fill('Morgan Studio')
    await page.getByLabel('What can we help with?').selectOption('project')
    await page.getByLabel('Your message').fill(message)
    await page.getByRole('button', { name: 'Send message' }).click()
    await expect(page.getByText(/Your message was sent/)).toBeVisible()
    await expect(page.getByLabel('Your message')).toBeEmpty()

    const {
      docs: [submission],
    } = await payload.find({
      collection: 'form-submissions',
      where: { email: { equals: email } },
    })
    expect(submission).toMatchObject({
      name,
      email,
      company: 'Morgan Studio',
      topic: 'project',
      message,
      locale: 'en',
      status: 'new',
    })
    expect((await request.get(`/api/form-submissions/${submission.id}`)).ok()).toBe(false)
    expect(
      (await request.post(`/api/form-submissions/${submission.id}/reply/email`)).status(),
    ).toBe(403)

    await login({ page, user: admin, serverURL: baseURL })
    await page.getByRole('link', { name: 'Show all Contact enquiries' }).click({ timeout: 15_000 })
    await page.getByRole('link', { name, exact: true }).click()
    await expect(page.locator('#field-email')).toHaveValue(email)
    await expect(page.locator('#field-message')).toHaveValue(message)
    const editor = page.locator('[data-field-path="reply"] [contenteditable="true"]')
    await page.getByLabel('Email template').selectOption('quote')
    await page.getByRole('button', { name: 'Insert template' }).click()
    await expect(page.locator('#field-replySubject')).toHaveValue(
      'Pricing and scope for your project',
    )
    await expect(editor).toContainText('{{Add the price and VAT details}}')
    const from = page.locator('#field-replyFrom')
    await from.locator('.rs__control').click()
    await page.locator('.rs__option', { hasText: 'sale@rheino.de' }).click()
    await editor.fill(reply)
    await editor.press('ControlOrMeta+a')
    await editor.press('ControlOrMeta+b')
    await expect(editor.locator('strong')).toHaveText(reply)
    const saved = page.waitForResponse(
      (res) =>
        res.request().method() === 'PATCH' &&
        new URL(res.url()).pathname === `/api/form-submissions/${submission.id}`,
    )
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    const savedResponse = await saved
    expect(savedResponse.status()).toBe(200)
    const { doc: draft } = await savedResponse.json()
    const mailLink = page.getByRole('link', { name: 'Open saved reply in email app' })
    await expect(mailLink).toHaveAttribute('href', new RegExp('^mailto:' + email))
    const href = await mailLink.getAttribute('href')
    expect(new URL(href!).searchParams.get('body')).toBe(reply)
    const recorded = page.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        new URL(res.url()).pathname.endsWith(`/reply/${outbox ? 'email' : 'external'}`),
    )
    await page
      .getByRole('button', { name: outbox ? 'Send reply' : 'Mark as answered externally' })
      .click()
    expect((await recorded).status()).toBe(200)
    await expect(page.getByText('Reply history', { exact: true })).toBeVisible()
    await expect(editor).toHaveText('')
    await page.getByLabel('Email template').selectOption('acknowledgement')
    await page.getByRole('button', { name: 'Insert template' }).click()
    await expect(editor).toContainText('We’ve received your enquiry')
    const updated = await payload.findByID({ collection: 'form-submissions', id: submission.id })
    expect(updated).toMatchObject({
      email,
      reply: null,
      replyHistory: [
        expect.objectContaining({
          from: 'sale@rheino.de',
          subject: 'Pricing and scope for your project',
          body: reply,
          method: outbox ? 'email' : 'external',
        }),
      ],
      status: outbox ? 'sent' : 'external',
      repliedAt: expect.any(String),
    })
    const duplicate = await page.request.post(
      `/api/form-submissions/${submission.id}/reply/${outbox ? 'email' : 'external'}`,
      { headers: { origin: new URL(page.url()).origin }, data: { updatedAt: draft.updatedAt } },
    )
    expect(duplicate.status()).toBe(409)

    const followUpSaved = page.waitForResponse(
      (res) =>
        res.request().method() === 'PATCH' &&
        new URL(res.url()).pathname === `/api/form-submissions/${submission.id}`,
    )
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    expect((await followUpSaved).status()).toBe(200)
    const followUpRecorded = page.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        new URL(res.url()).pathname.endsWith('/reply/external'),
    )
    await page.getByRole('button', { name: 'Mark as answered externally' }).click()
    expect((await followUpRecorded).status()).toBe(200)
    const followUp = await payload.findByID({ collection: 'form-submissions', id: submission.id })
    expect(followUp.replyHistory?.map(({ subject }) => subject)).toEqual([
      'Pricing and scope for your project',
      'Thanks for your enquiry',
    ])

    if (outbox) {
      const files = await readdir(outbox)
      const emails = await Promise.all(
        files.map(async (file) => JSON.parse(await readFile(join(outbox, file), 'utf8'))),
      )
      expect(emails.filter((entry) => entry.to === email)).toEqual([
        expect.objectContaining({
          from: 'sale@rheino.de',
          to: email,
          subject: 'Pricing and scope for your project',
          text: reply,
          html: expect.stringContaining(`<strong>${reply}</strong>`),
        }),
      ])
    }
  } finally {
    await payload.delete({ collection: 'form-submissions', where: { email: { equals: email } } })
    await payload.delete({ collection: 'users', id: admin.id })
    await payload.destroy()
  }
})
