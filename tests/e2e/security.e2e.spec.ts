import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { Secret, TOTP } from 'otpauth'

import { newAdminSetup } from '../../src/lib/admin-auth/second-factor'
import { login } from '../helpers/login'
import { getLocalTestPayload, seedTestUser } from '../helpers/seedUser'

const code = (key: string, steps = 0) =>
  new TOTP({ secret: Secret.fromBase32(key), digits: 6, period: 30 }).generate({
    timestamp: Date.now() + steps * 30_000,
  })

/** Everything the browser refused to load or run on `page`. */
function watchPolicy(page: Page) {
  const refused: string[] = []
  page.on('console', (message) => {
    if (/Content Security Policy/i.test(message.text()))
      refused.push(`${page.url()}: ${message.text()}`)
  })
  return refused
}

test('every kind of response carries the browser protections', async ({ request }) => {
  for (const path of ['/', '/en/pricing', '/login', '/admin/login', '/api/customer-session', '/api/orders', '/icon.svg']) {
    const headers = (await request.get(path)).headers()
    expect([path, headers['x-content-type-options']]).toEqual([path, 'nosniff'])
    expect([path, headers['x-frame-options']]).toEqual([path, 'SAMEORIGIN'])
    expect([path, headers['referrer-policy']]).toEqual([path, 'strict-origin-when-cross-origin'])
    expect(headers['permissions-policy']).toContain('camera=()')
    expect(headers['x-powered-by']).toBeUndefined()
    for (const rule of ["object-src 'none'", "base-uri 'self'", "frame-ancestors 'self'"])
      expect(headers['content-security-policy']).toContain(rule)
  }
  // The API answers no other website and nothing may keep its answers.
  const api = await request.get('/api/orders', { headers: { Origin: 'https://evil.example' } })
  expect(api.status()).toBe(403)
  expect(api.headers()['access-control-allow-origin']).toBeUndefined()
  expect(api.headers()['cache-control']).toBe('private, no-store')
  // No image with any text a stranger puts into the address.
  expect((await request.get('/api/og?title=hello')).status()).toBeGreaterThanOrEqual(400)
})

test('login and account pages run only scripts with their one-time number', async ({ request, page }) => {
  const nonce = async (path: string) =>
    /script-src [^;]*'nonce-([^']+)'/.exec(
      (await request.get(path, { maxRedirects: 0 })).headers()['content-security-policy'],
    )?.[1]
  for (const path of ['/login', '/en/login', '/signup', '/forgot-password', '/reset-password', '/verify-email', '/account', '/en/account/orders']) {
    const first = await nonce(path)
    expect([path, Boolean(first)]).toEqual([path, true])
    expect(await nonce(path)).not.toBe(first)
  }
  // Public pages are cached for everybody, so they can't have one.
  expect(await nonce('/')).toBeUndefined()

  const refused = watchPolicy(page)
  await page.goto('/login')
  await expect(page.getByRole('button', { name: 'Anmelden', exact: true })).toBeEnabled()
  expect(refused).toEqual([])
  // A script tag that got into the page does nothing.
  const ran = await page.evaluate(() => {
    const script = document.createElement('div')
    script.innerHTML = '<img src="/missing.png" onerror="window.__injected = true">'
    document.body.append(script)
    return new Promise((resolve) =>
      setTimeout(() => resolve((window as { __injected?: boolean }).__injected ?? false), 800),
    )
  })
  expect(ran).toBe(false)
  expect(refused.length).toBeGreaterThan(0)
})

test('two customers on one device never see each other’s pages', async ({ page }) => {
  test.setTimeout(60_000)
  const payload = await getLocalTestPayload()
  const suffix = randomUUID().slice(0, 8)
  const password = `Shared device password ${suffix}!`
  const people = await Promise.all(
    ['Anna', 'Berta'].map((firstName) =>
      payload.create({
        collection: 'customers',
        disableVerificationEmail: true,
        data: {
          email: `shared-${firstName.toLowerCase()}-${suffix}@example.test`,
          password,
          firstName,
          lastName: `Device${suffix}`,
          businessConfirmedAt: new Date().toISOString(),
          _verified: true,
        },
      }),
    ),
  )
  const signIn = async (email: string) => {
    await page.goto('/en/login')
    await page.getByLabel('Email address').fill(email)
    await page.getByLabel('Password', { exact: true }).fill(password)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page).toHaveURL(/\/en\/account$/)
  }
  const firstName = () => page.getByLabel('First name')
  try {
    await signIn(people[0].email)
    await expect(firstName()).toHaveValue('Anna')
    const stolen = (await page.context().cookies()).filter(({ name }) => /customer/.test(name))
    await page.getByRole('button', { name: /sign out|log out/i }).first().click()
    await expect(page).toHaveURL(/\/en\/login$/)

    // Back button and the same addresses, in both languages.
    await page.goBack()
    await expect(page.getByText('Anna')).toHaveCount(0)
    await expect(firstName()).toHaveCount(0)
    for (const path of ['/en/account', '/account', '/account/security', '/account/invoices']) {
      await page.goto(path)
      await expect(page).toHaveURL(/\/login/)
    }
    // A copy of the cookie from before the logout is worthless.
    await page.context().addCookies(stolen)
    await page.goto('/en/account')
    await expect(page).toHaveURL(/\/en\/login/)

    await signIn(people[1].email)
    await expect(firstName()).toHaveValue('Berta')
    await page.goto('/account')
    await expect(page.getByLabel('Vorname')).toHaveValue('Berta')
  } finally {
    await payload.delete({ collection: 'customers', where: { id: { in: people.map(({ id }) => id) } } })
    await payload.destroy()
  }
})

test('an admin with an authenticator signs in with a code and can replace the phone', async ({
  page,
  request,
}) => {
  test.setTimeout(60_000)
  const payload = await getLocalTestPayload()
  const admin = await seedTestUser(payload)
  const refused = watchPolicy(page)
  try {
    // Production answers a first login with this setup; development signs in without it.
    const setup = await newAdminSetup(payload, admin)
    const enrolled = await request.post('/api/users/login', {
      data: { ...admin, setup: setup.setup, code: code(setup.key, -1) },
    })
    expect(enrolled.status()).toBe(200)

    await page.goto('/admin/login?redirect=%2Fadmin%2Faccount')
    await page.fill('#field-email', admin.email)
    await page.fill('#field-password', admin.password)
    await page.getByRole('button', { name: 'Login' }).click()
    const field = page.getByLabel('Authenticator code')
    await expect(field).toBeFocused()
    await field.fill('000000x')
    await page.getByRole('button', { name: 'Login' }).click()
    await expect(page.locator('.admin-login [role="alert"]')).toContainText('wrong')
    await field.fill(code(setup.key))
    await page.getByRole('button', { name: 'Login' }).click()
    await expect(page).toHaveURL(/\/admin\/account$/)

    const box = page.locator('[data-second-factor]')
    await expect(box).toHaveAttribute('data-second-factor', 'on')
    await box.getByRole('button', { name: 'Set up a new phone' }).click()
    await box.getByLabel('Your own authenticator code').fill(setup.recoveryCodes[0])
    await box.getByRole('button', { name: 'Remove authenticator' }).click()
    // The session ended with the authenticator.
    await expect(page).toHaveURL(/\/admin\/login/)
    expect(refused).toEqual([])
  } finally {
    await payload.delete({ collection: 'users', id: admin.id })
    await payload.destroy()
  }
})

test('the admin turns the AI chat off on a phone and reads the security log', async ({
  page,
  request,
  baseURL,
}) => {
  test.setTimeout(60_000)
  await page.setViewportSize({ width: 375, height: 812 })
  const payload = await getLocalTestPayload()
  const admin = await seedTestUser(payload)
  const ask = async () => {
    const response = await request.post('/api/chat', {
      headers: { origin: baseURL! },
      data: {
        locale: 'en',
        path: '/en/pricing',
        messages: [{ role: 'user', content: 'What does a website cost?' }],
      },
    })
    return response.text()
  }
  try {
    await login({ page, serverURL: baseURL, user: admin })
    await page.goto('/admin/globals/site-switches')
    const chat = page.getByRole('checkbox', { name: 'AI answers in the website chat' })
    await expect(chat).toBeChecked()
    await chat.uncheck()
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.getByText('Updated successfully').first()).toBeVisible()
    // The next question already stays on our server, and still gets the matching pages.
    const answer = await ask()
    expect(answer).toContain('AI answers are currently unavailable')
    expect(answer).toContain('"type":"source-url"')

    await page.goto('/admin/collections/security-events')
    await expect(page.getByText('Admin signed in').first()).toBeVisible()
    await expect(page.getByText(`admin ${admin.id}`).first()).toBeVisible()
    await expect(page.getByRole('link', { name: 'Create New' })).toHaveCount(0)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  } finally {
    await payload.updateGlobal({ slug: 'site-switches', data: { aiChat: true } })
    await payload.delete({ collection: 'users', id: admin.id })
    await payload.destroy()
  }
})
