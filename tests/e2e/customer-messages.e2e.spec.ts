import { randomUUID } from 'node:crypto'
import { expect, test, type Locator, type Page } from '@playwright/test'
import type { Payload } from 'payload'

import { login } from '../helpers/login'
import { getLocalTestPayload, seedTestUser } from '../helpers/seedUser'

async function seedCustomer(payload: Payload) {
  const password = `Messages test ${randomUUID()}!`
  const customer = await payload.create({
    collection: 'customers',
    data: {
      email: `e2e-messages-${randomUUID()}@example.test`,
      password,
      firstName: 'Message',
      lastName: 'Reader',
      businessConfirmedAt: new Date().toISOString(),
      _verified: true,
    },
    disableVerificationEmail: true,
  })
  return { customer, password }
}

async function choose(field: Locator, search: string, option: string | RegExp) {
  await field.locator('.rs__control').click()
  await field.locator('input').fill(search)
  await field.page().locator('.rs__option', { hasText: option }).first().click()
}

const noHorizontalScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/en/login')
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/en\/account$/)
}

test.describe('Customer messages', () => {
  test.describe.configure({ mode: 'serial' })
  let payload: Payload
  let admin: Awaited<ReturnType<typeof seedTestUser>>
  let reader: Awaited<ReturnType<typeof seedCustomer>>

  test.beforeAll(async () => {
    payload = await getLocalTestPayload()
    admin = await seedTestUser(payload)
    reader = await seedCustomer(payload)
  })

  test.afterAll(async () => {
    // Deleting the customer also deletes their messages.
    await payload.delete({ collection: 'customers', id: reader.customer.id })
    await payload.delete({ collection: 'users', id: admin.id })
    await payload.destroy()
  })

  test('the admin writes and sends a message on a phone', async ({ page, baseURL }) => {
    test.setTimeout(90_000)
    page.setDefaultTimeout(15_000)
    await page.setViewportSize({ width: 390, height: 844 })
    await login({ page, user: admin, serverURL: baseURL })
    await page.goto('/admin/collections/customer-messages/create')

    await choose(page.locator('#field-customer'), reader.customer.email, reader.customer.email)
    await choose(page.locator('#field-locale'), 'English', 'English')
    await page.locator('#field-subject').fill('Section two is live')
    await page
      .locator('#field-body')
      .fill('Hello,\n\nthe second section of your website is live.\nHave a look.')
    await page.locator('#field-link__url').fill('https://staging.example.com/section-two')
    await page.locator('#field-link__label').fill('Open section two')
    expect(await noHorizontalScroll(page)).toBe(true)

    const created = page.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        new URL(res.url()).pathname === '/api/customer-messages',
    )
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    expect((await created).status()).toBe(201)
    await expect(page).toHaveURL(/\/admin\/collections\/customer-messages\/\d+$/)
    const id = Number(new URL(page.url()).pathname.split('/').at(-1))

    await choose(page.locator('#field-status'), 'Sent', 'Sent')
    const sent = page.waitForResponse(
      (res) =>
        res.request().method() === 'PATCH' &&
        new URL(res.url()).pathname === `/api/customer-messages/${id}`,
    )
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    expect((await sent).status()).toBe(200)

    // The email goes out after the save; then the message records it.
    await expect
      .poll(
        async () =>
          (await payload.findByID({ collection: 'customer-messages', id, depth: 0 })).emailedAt,
        { timeout: 15_000 },
      )
      .toBeTruthy()

    // Once sent, the content is read-only.
    await page.reload()
    await expect(page.locator('#field-subject')).toBeDisabled()
    await expect(page.locator('#field-body')).toBeDisabled()
    expect(await noHorizontalScroll(page)).toBe(true)
  })

  test('the customer sees the unread message and opening it marks it read', async ({ page }) => {
    await signIn(page, reader.customer.email, reader.password)

    // The navbar's account link and the portal menu show the unread message.
    await expect(page.locator('[data-unread-dot]').first()).toBeAttached()
    const menu = page.getByRole('navigation', { name: 'Account menu' })
    await expect(menu.getByRole('link', { name: /Messages/ })).toContainText('1')

    await menu.getByRole('link', { name: /Messages/ }).click()
    await expect(page).toHaveURL(/\/en\/account\/messages$/)
    await expect(page.getByRole('heading', { name: 'Messages', level: 2 })).toBeVisible()
    const row = page.getByRole('listitem').filter({ hasText: 'Section two is live' })
    await expect(row).toContainText('New')

    await row.getByRole('link').click()
    await expect(page).toHaveURL(/\/en\/account\/messages\/\d+$/)
    await expect(page.getByRole('heading', { name: 'Section two is live' })).toBeVisible()
    await expect(page.locator('[data-message-body]')).toContainText(
      'the second section of your website is live.',
    )
    const link = page.getByRole('link', { name: /Open section two/ })
    await expect(link).toHaveAttribute('href', 'https://staging.example.com/section-two')
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    await expect(page.getByRole('link', { name: 'Contact form' })).toBeVisible()

    // Read now: the badge is gone and the list says so.
    await page.getByRole('link', { name: 'All messages' }).click()
    await expect(
      page.getByRole('listitem').filter({ hasText: 'Section two is live' }),
    ).toContainText('Read')
    await expect(page.locator('[data-unread-messages]')).toHaveCount(0)
    await expect(page.locator('[data-unread-dot]')).toHaveCount(0)
  })

  test('the admin sends a failed email again', async ({ page, baseURL, playwright }) => {
    const message = await payload.create({
      collection: 'customer-messages',
      data: {
        customer: reader.customer.id,
        locale: 'de',
        status: 'sent',
        subject: 'Retry',
        body: 'Retry the email.',
      },
    })
    // As if the mail server had been down.
    await payload.update({
      collection: 'customer-messages',
      id: message.id,
      data: { emailedAt: null },
      overrideAccess: true,
      context: { messageSystem: true },
    })

    // Nobody but the admin can trigger it.
    const visitor = await playwright.request.newContext({ baseURL })
    expect((await visitor.post(`/api/customer-messages/${message.id}/email`)).status()).toBe(403)
    await visitor.dispose()

    await login({ page, user: admin, serverURL: baseURL })
    await page.goto(`/admin/collections/customer-messages/${message.id}`)
    await expect(page.getByText('The email has not gone out yet')).toBeVisible()
    await page.getByRole('button', { name: 'Send the email again' }).click()
    await expect(page.getByText('Sent and emailed.')).toBeVisible()
    expect(
      (await payload.findByID({ collection: 'customer-messages', id: message.id })).emailedAt,
    ).toBeTruthy()
  })

  test('a customer cannot open another customer’s message', async ({ page }) => {
    const other = await seedCustomer(payload)
    try {
      const { docs } = await payload.find({
        collection: 'customer-messages',
        where: { customer: { equals: reader.customer.id } },
        depth: 0,
      })
      await signIn(page, other.customer.email, other.password)
      const response = await page.goto(`/en/account/messages/${docs[0].id}`)
      expect(response?.status()).toBe(404)
    } finally {
      await payload.delete({ collection: 'customers', id: other.customer.id })
    }
  })
})
