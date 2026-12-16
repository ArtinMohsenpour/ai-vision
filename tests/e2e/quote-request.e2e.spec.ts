import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

import { login } from '../helpers/login'
import { seedTestUser } from '../helpers/seedUser'
import { openOrderPage, projectQuestions, shopFixture, websiteOrdering } from '../helpers/shop'

type Fixture = Awaited<ReturnType<typeof shopFixture>>

const DESCRIPTION_LABEL = 'What do you need, and is there anything special?'
const description =
  'A website for our bakery: menu, opening hours and a small gallery.\nBoth German and English.'

/** Opens a quote page and waits until the form reacts to input (after hydration). */
async function openQuotePage(page: Page, path: string) {
  await page.goto(path)
  await page.locator('[data-quote-ready]').waitFor()
}

/** A throwaway verified business customer; deleting it also removes its quote requests. */
async function createCustomer(shop: Fixture) {
  const password = `Quote test ${randomUUID()}!`
  const customer = await shop.payload.create({
    collection: 'customers',
    data: {
      email: `e2e-quote-${randomUUID()}@example.test`,
      password,
      firstName: 'Quote',
      lastName: 'Tester',
      businessConfirmedAt: new Date().toISOString(),
      _verified: true,
    },
    disableVerificationEmail: true,
  })
  return { customer, password }
}

async function fillLogin(page: Page, email: string, password: string) {
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
}

test.describe('Quote requests', () => {
  test.describe.configure({ mode: 'serial' })

  test('the order page shows both buttons and the quote form asks the questions without prices', async ({
    page,
    request,
  }) => {
    const shop = await shopFixture(request)
    try {
      await shop.settings({ orderingEnabled: true })
      const service = await shop.createService({
        ...websiteOrdering(),
        questions: projectQuestions(),
      })
      const orderPath = `/en/services/${service.slug}/order`
      const quotePath = `/en/services/${service.slug}/quote`
      await openOrderPage(page, orderPath)

      const choose = page.getByRole('link', { name: 'Choose a package' })
      await expect(choose).toHaveAttribute('href', orderPath)
      await expect(choose).toHaveAttribute('aria-current', 'page')
      const quote = page.getByRole('link', { name: 'Request a quote' })
      await expect(quote).toHaveAttribute('href', quotePath)
      await expect(quote).not.toHaveAttribute('aria-current', 'page')

      await quote.click()
      await expect(page).toHaveURL(new RegExp(`${quotePath}$`))
      await page.locator('[data-quote-ready]').waitFor()
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        `Request a quote for ${service.title}`,
      )
      await expect(page.getByRole('link', { name: 'Request a quote' })).toHaveAttribute(
        'aria-current',
        'page',
      )
      await expect(page.getByRole('link', { name: 'Choose a package' })).toHaveAttribute(
        'href',
        orderPath,
      )
      const main = page.getByRole('main')
      await expect(main.getByRole('heading', { name: 'Your project', exact: true })).toBeVisible()
      await expect(main.getByRole('group', { name: 'Design' })).toBeVisible()
      await expect(main.getByRole('group', { name: 'Domain and hosting' })).toBeVisible()
      await expect(main.getByText('Designed from scratch for your brand.')).toBeVisible()
      // Rheino prices the quote: no prices, "no extra cost" labels or extra days.
      await expect(main).not.toContainText('€')
      await expect(main).not.toContainText('No extra cost')
      await expect(main).not.toContainText('+5 days')
      await expect(main.getByRole('heading', { name: 'Describe your project' })).toBeVisible()
      await expect(main.getByLabel(DESCRIPTION_LABEL)).toBeVisible()
      await expect(main).toContainText(
        'No payment now. We check your request and answer in your account.',
      )
      // Signed out: the sign-in step instead of the send button.
      await expect(page.locator('[data-sign-in-step]')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Send request' })).toHaveCount(0)
    } finally {
      await shop.cleanup()
    }
  })

  test('German quote form', async ({ page, request }) => {
    const shop = await shopFixture(request)
    const { customer, password } = await createCustomer(shop)
    try {
      await shop.settings({ orderingEnabled: true })
      const service = await shop.createService({
        ...websiteOrdering(),
        questions: projectQuestions(),
      })
      await page.goto('/en/login')
      await fillLogin(page, customer.email, password)
      await expect(page).not.toHaveURL(/\/login/)

      await openQuotePage(page, `/leistungen/${service.slug}/quote`)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        `Angebot für ${service.title} anfragen`,
      )
      await expect(page.getByRole('link', { name: 'Paket wählen' })).toHaveAttribute(
        'href',
        `/leistungen/${service.slug}/order`,
      )
      await expect(page.getByRole('link', { name: 'Angebot anfragen' })).toHaveAttribute(
        'aria-current',
        'page',
      )
      await expect(page.getByRole('heading', { name: 'Ihr Projekt', exact: true })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Beschreiben Sie Ihr Projekt' })).toBeVisible()
      await expect(
        page.getByText(
          'Keine Zahlung jetzt. Wir prüfen Ihre Anfrage und antworten in Ihrem Konto.',
        ),
      ).toBeVisible()
      await expect(page.getByRole('button', { name: 'Anfrage senden' })).toBeEnabled()

      // Sending without answers or text points at what is missing instead of sending.
      await page.getByRole('button', { name: 'Anfrage senden' }).click()
      await expect(page.getByRole('alert').first()).toBeVisible()
      await expect(page).toHaveURL(new RegExp(`/leistungen/${service.slug}/quote`))
    } finally {
      await shop.payload.delete({ collection: 'customers', id: customer.id })
      await shop.cleanup()
    }
  })

  test('a quote-only service redirects to the quote form without the switch', async ({
    page,
    request,
  }) => {
    const shop = await shopFixture(request)
    try {
      await shop.settings({ orderingEnabled: true })
      const service = await shop.createService({ mode: 'quote' })
      const response = await page.goto(`/en/services/${service.slug}/order`)
      // A real HTTP redirect, not a page that navigates on its own.
      expect(response?.request().redirectedFrom()?.url()).toMatch(/\/order$/)
      await expect(page).toHaveURL(new RegExp(`/en/services/${service.slug}/quote$`))
      await page.locator('[data-quote-ready]').waitFor()
      await expect(page.getByRole('heading', { level: 1 })).toContainText(service.title)
      await expect(page.getByRole('link', { name: 'Choose a package' })).toHaveCount(0)
      // No questions: the form starts with the description.
      await expect(page.getByRole('heading', { name: 'Your project', exact: true })).toHaveCount(0)
      await expect(page.getByRole('heading', { name: 'Describe your project' })).toBeVisible()
      await expect(page.getByLabel(DESCRIPTION_LABEL)).toBeVisible()
    } finally {
      await shop.cleanup()
    }
  })

  test('closed ordering redirects to the quote form', async ({ page, request }) => {
    const shop = await shopFixture(request)
    try {
      await shop.settings({ orderingEnabled: false })
      const service = await shop.createService({
        ...websiteOrdering(),
        questions: projectQuestions(),
      })
      const quotePath = `/en/services/${service.slug}/quote`
      // The site refreshes its cached settings right after the save; allow that moment.
      await expect
        .poll(
          async () => {
            await page.goto(`/en/services/${service.slug}/order`)
            return new URL(page.url()).pathname
          },
          { timeout: 5_000 },
        )
        .toBe(quotePath)
      await page.locator('[data-quote-ready]').waitFor()
      await expect(page.getByRole('link', { name: 'Choose a package' })).toHaveCount(0)
      await expect(page.getByRole('group', { name: 'Design' })).toBeVisible()
    } finally {
      await shop.cleanup()
    }
  })

  test('sign-in keeps the answers and the description, then the request is stored', async ({
    page,
    request,
    browser,
  }) => {
    test.setTimeout(90_000)
    const shop = await shopFixture(request)
    const { customer, password } = await createCustomer(shop)
    try {
      await shop.settings({ orderingEnabled: true })
      const service = await shop.createService({
        ...websiteOrdering(),
        questions: projectQuestions(),
      })
      const [design, hosting] = service.ordering!.questions!
      await openQuotePage(page, `/en/services/${service.slug}/quote`)
      await page.getByRole('radio', { name: 'Custom design' }).check()
      await page.getByRole('radio', { name: 'Set it up for me, pay hosting yearly' }).check()
      await page.getByLabel(DESCRIPTION_LABEL).fill(description)
      // The text is never put into the URL.
      expect(page.url()).not.toContain('bakery')

      const step = page.locator('[data-sign-in-step]')
      await step.getByRole('link', { name: 'Sign in' }).click()
      await expect(page).toHaveURL(/\/en\/login\?next=/)
      await fillLogin(page, customer.email, password)

      // Back on the quote form with the same answers and text.
      await expect(page).toHaveURL(new RegExp(`/en/services/${service.slug}/quote\\?answers=`))
      await page.locator('[data-quote-ready]').waitFor()
      await expect(page.getByRole('radio', { name: 'Custom design' })).toBeChecked()
      await expect(
        page.getByRole('radio', { name: 'Set it up for me, pay hosting yearly' }),
      ).toBeChecked()
      await expect(page.getByLabel(DESCRIPTION_LABEL)).toHaveValue(description)
      await expect(page.locator('[data-sign-in-step]')).toHaveCount(0)

      await page.getByRole('button', { name: 'Send request' }).click()
      await expect(page).toHaveURL(/\/en\/account\/requests\/\d+\?sent=1$/)
      const id = Number(/\/requests\/(\d+)/.exec(page.url())![1])

      const { docs } = await shop.payload.find({
        collection: 'quote-requests',
        where: { customer: { equals: customer.id } },
        depth: 0,
      })
      expect(docs.map((doc) => doc.id)).toEqual([id])
      expect(docs[0].serviceSlug).toBe(service.slug)
      expect(docs[0].description).toBe(description)
      expect(docs[0].answers?.map((answer) => [answer.questionId, answer.answerId])).toEqual([
        [design.id, design.answers![1].id],
        [hosting.id, hosting.answers![2].id],
      ])

      // The detail page: thank-you note, status, answers, the description with its line break.
      const main = page.getByRole('main')
      await expect(main.getByText('Thank you. We received your request')).toBeVisible()
      await expect(main.getByText('Received', { exact: true })).toBeVisible()
      await expect(main.getByText('Custom design')).toBeVisible()
      await expect(main.locator('[data-request-description]')).toHaveText(description)
      // The saved draft was cleared when the request was sent.
      expect(
        await page.evaluate(
          (slug) => window.localStorage.getItem(`rheino-quote:${slug}`),
          service.slug,
        ),
      ).toBeNull()

      await page.goto('/en/account/requests')
      const row = page.getByRole('listitem').filter({ hasText: service.title })
      await expect(row).toContainText(docs[0].number!)
      await expect(row).toContainText('Received')
      await row.getByRole('link', { name: 'View' }).click()
      await expect(page).toHaveURL(new RegExp(`/en/account/requests/${id}$`))

      // Another customer cannot open it.
      const other = await createCustomer(shop)
      try {
        const context = await browser.newContext({ baseURL: page.url().split('/en/')[0] })
        const otherPage = await context.newPage()
        await otherPage.goto('/en/login')
        await fillLogin(otherPage, other.customer.email, other.password)
        await expect(otherPage).not.toHaveURL(/\/login/)
        const response = await otherPage.goto(`/en/account/requests/${id}`)
        expect(response?.status()).toBe(404)
        await context.close()
      } finally {
        await shop.payload.delete({ collection: 'customers', id: other.customer.id })
      }

      // The admin's answer appears with the new status.
      await shop.payload.update({
        collection: 'quote-requests',
        id,
        data: { reply: 'Gladly. We suggest a fixed price of 1,200 euros.' },
      })
      await page.goto(`/en/account/requests/${id}`)
      await expect(page.getByRole('heading', { name: 'Our answer', exact: true })).toBeVisible()
      await expect(page.getByText('We suggest a fixed price of 1,200 euros.')).toBeVisible()
      await expect(page.getByRole('main').getByText('Answered', { exact: true })).toBeVisible()

      // German menu.
      await page.goto('/account/requests')
      await expect(
        page.getByRole('navigation', { name: 'Kontomenü' }).getByRole('link', { name: 'Anfragen' }),
      ).toHaveAttribute('aria-current', 'page')
    } finally {
      await shop.payload.delete({ collection: 'customers', id: customer.id })
      await shop.cleanup()
    }
  })

  test('pricing table and offer link to the quote form', async ({ page, request }) => {
    const shop = await shopFixture(request)
    try {
      await shop.settings({ orderingEnabled: true })
      const service = await shop.createService({ mode: 'quote' })
      const quotePath = `/en/services/${service.slug}/quote`
      const host = await shop.createService({ mode: 'off' }, 'Quote offer page')
      await shop.updateService(host.id, {
        sections: [
          {
            blockType: 'fullWidth',
            tone: 'plain',
            alignment: 'top',
            column1: {
              content: [{ type: 'offer', offerService: service.id, offerLayout: 'package' }],
            },
          },
        ] as never,
      })

      await page.goto('/en/pricing')
      await expect(
        page
          .getByRole('article', { name: service.title })
          .getByRole('link', { name: 'Request a quote' }),
      ).toHaveAttribute('href', quotePath)

      await page.goto(`/en/services/${host.slug}`)
      await expect(
        page.locator('[data-offer="quote"]').getByRole('link', { name: 'Request a quote' }),
      ).toHaveAttribute('href', quotePath)

      await page.goto(`/en/services/${service.slug}`)
      await expect(
        page.getByRole('main').getByRole('link', { name: 'Request a quote' }).first(),
      ).toHaveAttribute('href', quotePath)
    } finally {
      await shop.cleanup()
    }
  })

  test('tracks a quote as a project and shows its name in the maintenance quote picker', async ({
    page,
    request,
    browser,
    baseURL,
  }) => {
    const shop = await shopFixture(request)
    const { customer, password } = await createCustomer(shop)
    const admin = await seedTestUser(shop.payload)
    const cms = await browser.newPage({ baseURL })
    try {
      const quote = await shop.payload.create({
        collection: 'quote-requests',
        data: {
          customer: customer.id,
          status: 'new',
          projectStatus: 'quote_only',
          serviceTitle: 'Website design',
          description,
        },
      })
      await page.goto('/en/login')
      await fillLogin(page, customer.email, password)
      await expect(page).toHaveURL(/\/en\/account$/)
      await page.goto('/en/account/projects')
      const projects = page.getByRole('region', { name: 'Projects from quotes' })
      await expect(projects).toHaveCount(0)

      await login({ page: cms, user: admin, serverURL: baseURL })
      await cms.goto(`/admin/collections/quote-requests/${quote.id}`)
      const chooseStatus = async (label: string) => {
        await cms.locator('#field-projectStatus .rs__control').click()
        await cms.locator('.rs__option', { hasText: label }).click()
        const saving = cms.waitForResponse(
          (response) =>
            response.request().method() === 'PATCH' &&
            new URL(response.url()).pathname === `/api/quote-requests/${quote.id}`,
        )
        await cms.getByRole('button', { name: 'Save', exact: true }).click()
        expect((await saving).status()).toBe(200)
      }
      await cms.locator('#field-projectName').fill('Bakery website redesign')
      await chooseStatus('In progress')
      await page.reload()
      await expect(projects.getByRole('heading', { name: 'Bakery website redesign' })).toBeVisible()
      await expect(projects.getByText('In progress')).toBeVisible()
      await chooseStatus('Delivered')
      await page.reload()
      await expect(projects.getByText('Delivered')).toBeVisible()
      await projects.getByRole('link', { name: 'View request and payments' }).click()
      await expect(page.getByText('Work status · Delivered')).toBeVisible()
      await expect(page.getByText('Received', { exact: true })).toBeVisible()

      await cms.goto('/admin/collections/maintenance-enrollments/create')
      const picker = cms.locator('#field-quoteRequest')
      await picker.locator('.rs__control').click()
      await picker.locator('input').fill('Bakery website redesign')
      const option = cms.locator('.rs__option', {
        hasText: `${quote.number} · Bakery website redesign · Quote Tester`,
      })
      await expect(option).toBeVisible()
      await option.click()
      await expect(picker).toContainText('Bakery website redesign · Quote Tester')

      await page.goto('/account/projects')
      await expect(
        page.getByRole('region', { name: 'Projekte aus Anfragen' }).getByText('Geliefert'),
      ).toBeVisible()
    } finally {
      await cms.close()
      await shop.payload.delete({ collection: 'users', id: admin.id })
      await shop.payload.delete({ collection: 'customers', id: customer.id })
      await shop.cleanup()
    }
  })
})
