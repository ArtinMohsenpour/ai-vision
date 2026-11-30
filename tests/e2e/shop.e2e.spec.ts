import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'

import { linkFromMail } from '../helpers/mail'
import { openOrderPage, projectQuestions, shopFixture, websiteOrdering } from '../helpers/shop'

test.describe('Shop', () => {
  test.describe.configure({ mode: 'serial' })

  test('pricing page lists an orderable service with its from price', async ({ page, request }) => {
    const shop = await shopFixture(request)
    try {
      await shop.settings({ orderingEnabled: true })
      const service = await shop.createService(websiteOrdering())
      await page.goto('/en/pricing')
      const card = page.getByRole('article', { name: service.title })
      await expect(card).toContainText('from €200')
      await expect(card).toContainText('Simple website')
      // Extras with their live prices, and the delivery time.
      await expect(card.getByRole('listitem').filter({ hasText: 'CMS' })).toContainText('+€350')
      await expect(card.getByRole('listitem').filter({ hasText: 'AI chatbot' })).toContainText('+€450')
      await expect(card).toContainText('Ready in about 7 working days')
      await expect(card.getByRole('link', { name: 'Configure' })).toHaveAttribute(
        'href',
        `/en/services/${service.slug}/order`,
      )

      await page.goto(`/en/services/${service.slug}`)
      await expect(page.getByRole('link', { name: 'Configure and order' })).toHaveAttribute(
        'href',
        `/en/services/${service.slug}/order`,
      )
    } finally {
      await shop.cleanup()
    }
  })

  test('quote services show request a quote', async ({ page, request }) => {
    const shop = await shopFixture(request)
    try {
      await shop.settings({ orderingEnabled: true })
      const service = await shop.createService({ mode: 'quote' })
      await page.goto('/en/pricing')
      const card = page.getByRole('article', { name: service.title })
      await expect(card).toContainText('Price on request')
      await expect(card.getByRole('link', { name: 'Request a quote' })).toHaveAttribute(
        'href',
        `/en/services/${service.slug}/quote`,
      )
    } finally {
      await shop.cleanup()
    }
  })

  test('closed ordering hides order buttons but keeps quotes', async ({ page, request }) => {
    const shop = await shopFixture(request)
    try {
      await shop.settings({ orderingEnabled: false })
      const orderable = await shop.createService(websiteOrdering())
      const quote = await shop.createService({ mode: 'quote' })
      await page.goto('/en/pricing')
      await expect(page.getByRole('article', { name: orderable.title })).toHaveCount(0)
      await expect(page.getByRole('article', { name: quote.title })).toBeVisible()
    } finally {
      await shop.cleanup()
    }
  })

  test('order page totals follow the selected extras', async ({ page, request }) => {
    const shop = await shopFixture(request)
    try {
      await shop.settings({ orderingEnabled: true })
      const service = await shop.createService(websiteOrdering())
      const [cms, chat] = service.ordering!.extras!.map((extra) => extra.id!)
      await openOrderPage(page, `/en/services/${service.slug}/order?extras=${cms}`)
      const summary = page.getByRole('region', { name: 'Your order' })
      const cmsRow = page.getByRole('button', { name: /^CMS/ })
      const chatRow = page.getByRole('button', { name: /^AI chatbot/ })
      await expect(cmsRow).toHaveAttribute('aria-pressed', 'true')
      await expect(summary.getByText('€550', { exact: true })).toBeVisible()
      await expect(summary).toContainText('about 12 working days')

      await chatRow.click()
      await expect(chatRow).toHaveAttribute('aria-pressed', 'true')
      await expect(summary.getByText('€1,000', { exact: true })).toBeVisible()
      await expect(summary).toContainText('about 16 working days')
      await expect(page).toHaveURL(new RegExp(`extras=${cms}(%2C|,)${chat}`))

      await chatRow.click()
      await expect(chatRow).toHaveAttribute('aria-pressed', 'false')
      await expect(summary.getByText('€550', { exact: true })).toBeVisible()
    } finally {
      await shop.cleanup()
    }
  })

  test('the preview shows the focused extra and the Stripe note', async ({ page, request }) => {
    const shop = await shopFixture(request)
    try {
      await shop.settings({ orderingEnabled: true })
      const service = await shop.createService(websiteOrdering())
      await openOrderPage(page, `/en/services/${service.slug}/order`)
      // The order page sits under its service: Services / <service> / Order.
      const crumbs = page.getByRole('navigation', { name: 'Breadcrumb' })
      await expect(crumbs.getByRole('link', { name: 'Services' })).toHaveAttribute('href', '/en/services')
      await expect(crumbs.getByRole('link', { name: service.title })).toHaveAttribute(
        'href',
        `/en/services/${service.slug}`,
      )
      await expect(crumbs.locator('[aria-current="page"]')).toHaveText('Order')
      await page.getByRole('button', { name: /^AI chatbot/ }).click()
      const preview = page.getByRole('region', { name: 'Preview' })
      await expect(preview).toContainText('A chat assistant trained on your services')
      await expect(preview).toContainText('Trained on your content')
      await expect(
        page.getByText(
          'Secure payment by Stripe. Your card details go straight to Stripe. We never see or store them.',
        ),
      ).toBeVisible()
    } finally {
      await shop.cleanup()
    }
  })

  test('shows a video preview on top and lets the customer pick a maintenance plan', async ({
    page,
    request,
  }) => {
    const shop = await shopFixture(request)
    // The smallest well-formed MP4: an "ftyp" box followed by an empty "free" box.
    const clip = Buffer.from('0000001866747970' + '69736f6d00000200' + '69736f6d6d703431' + '0000000866726565', 'hex')
    const video = await shop.payload.create({
      collection: 'media',
      data: { alt: 'CMS demo clip' },
      file: { name: `cms-clip-${Date.now()}.mp4`, mimetype: 'video/mp4', data: clip, size: clip.length },
    })
    try {
      await shop.settings({ orderingEnabled: true, vatRate: '0' })
      const ordering = websiteOrdering()
      const service = await shop.createService({
        ...ordering,
        extras: ordering.extras!.map((extra, index) =>
          index === 0 ? { ...extra, maintenanceSurcharge: 2000, image: video.id } : extra,
        ),
        maintenancePrice: 5000,
        maintenancePlusPrice: 20000,
        maintenancePlusHours: 2,
      })
      await page.setViewportSize({ width: 1280, height: 900 })
      await openOrderPage(page, `/en/services/${service.slug}/order`)
      // Without questions the steps start at the extras.
      await expect(page.locator('[data-step]')).toHaveText([
        /^\s*1\s*Extras/,
        /^\s*2\s*Maintenance after launch/,
      ])

      // The focused extra's video sits on top of the preview, muted and looping; no "Preview" label.
      const preview = page.locator('#extra-preview')
      const player = preview.locator('video')
      await expect(player).toHaveAttribute('aria-label', 'CMS demo clip')
      await expect(player.locator('source')).toHaveAttribute('type', 'video/mp4')
      expect(await player.evaluate((node: HTMLVideoElement) => [node.muted, node.loop, node.autoplay])).toEqual([
        true,
        true,
        true,
      ])
      await expect(preview).not.toContainText('Preview')

      // Maintenance: €50 plus €20 for the CMS extra; Plus is one price.
      const plans = page.getByRole('group', { name: 'Maintenance after launch' })
      await page.getByRole('button', { name: /^CMS/ }).click()
      await plans.getByRole('radio', { name: /^Maintenance €70/ }).check()
      const summary = page.locator('[data-maintenance-summary]')
      await expect(summary).toContainText('Maintenance from launch')
      await expect(summary).toContainText('€70 / month')
      await expect(page.locator('[data-after-launch]')).toContainText('not charged now')
      await expect(page.getByRole('region', { name: 'Your order' })).toContainText('€550')

      await plans.getByRole('radio', { name: /^Maintenance Plus/ }).check()
      await expect(summary).toContainText('€200 / month')
      await expect(page).toHaveURL(/maintenance=plus/)
      await page.reload()
      await page.locator('[data-order-ready]').waitFor()
      await expect(plans.getByRole('radio', { name: /^Maintenance Plus/ })).toBeChecked()

      // Visitors who prefer less motion get controls instead of autoplay.
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.reload()
      await page.locator('[data-order-ready]').waitFor()
      expect(await preview.locator('video').evaluate((node: HTMLVideoElement) => [node.autoplay, node.controls])).toEqual([
        false,
        true,
      ])
    } finally {
      // Before cleanup, which closes the Payload connection.
      await shop.payload.delete({ collection: 'media', id: video.id }).catch(() => undefined)
      await shop.cleanup()
    }
  })

  test('asks the project questions first and blocks payment until they are answered', async ({
    page,
    request,
  }) => {
    test.setTimeout(90_000)
    const shop = await shopFixture(request)
    const password = `Shop questions test ${randomUUID()}!`
    const customer = await shop.payload.create({
      collection: 'customers',
      data: {
        email: `e2e-shop-questions-${randomUUID()}@example.test`,
        password,
        firstName: 'Shop',
        lastName: 'Questions',
        businessConfirmedAt: new Date().toISOString(),
        _verified: true,
      },
      disableVerificationEmail: true,
    })
    try {
      await shop.settings({ orderingEnabled: true, vatRate: '0' })
      const service = await shop.createService({
        ...websiteOrdering(),
        questions: projectQuestions(),
        maintenancePrice: 5000,
      })
      const orderPage = `/en/services/${service.slug}/order`
      await page.setViewportSize({ width: 1280, height: 900 })
      // `next` is the path without the locale prefix, as the order page's own links send it.
      await page.goto(`/en/login?next=${encodeURIComponent(`/services/${service.slug}/order`)}`)
      await page.getByLabel('Email address').fill(customer.email)
      await page.getByLabel('Password', { exact: true }).fill(password)
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      await expect(page).toHaveURL(new RegExp(`${orderPage}$`))
      await page.locator('[data-order-ready]').waitFor()

      // Numbered steps: the project questions come first.
      await expect(page.locator('[data-step]')).toHaveText([
        /^\s*1\s*Your project/,
        /^\s*2\s*Extras/,
        /^\s*3\s*Maintenance after launch/,
      ])
      const design = page.getByRole('group', { name: 'Design' })
      const hosting = page.getByRole('group', { name: 'Domain and hosting' })
      await expect(design.getByRole('radio', { name: /^Custom design/ })).not.toBeChecked()
      await expect(design.getByRole('radio', { name: /^Custom design/ })).toHaveAccessibleName(/\+€900/)

      // Paying with open questions points to step 1 instead.
      await page.getByRole('checkbox', { name: /I order as a business/ }).check()
      await page.getByRole('button', { name: 'Continue to payment' }).click()
      await expect(
        page.getByRole('alert').filter({ hasText: 'Please answer the questions in step 1 first.' }),
      ).toBeVisible()
      await expect(design.getByRole('radio', { name: /^Simple design/ })).toBeFocused()
      await expect(page).toHaveURL(new RegExp(`${orderPage}$`))

      // A one-off answer is part of the order; recurring hosting is listed for after launch.
      const summary = page.getByRole('region', { name: 'Your order' })
      await design.getByRole('radio', { name: /^Custom design/ }).check()
      await expect(summary).toContainText('+ Custom design')
      await expect(summary).toContainText('€1,100')
      await hosting.getByRole('radio', { name: /pay hosting yearly/ }).check()
      const later = page.locator('[data-after-launch]')
      await expect(later).toContainText('Set it up for me, pay hosting yearly')
      await expect(later).toContainText('€150 / year')
      await expect(later).toContainText('not charged now')
      await expect(summary).toContainText('€1,100')
      await expect(page.getByRole('alert').filter({ hasText: 'step 1' })).toHaveCount(0)

      // The answers live in the URL, so a reload (or a sign-in) keeps them.
      await expect(page).toHaveURL(/answers=/)
      await page.reload()
      await page.locator('[data-order-ready]').waitFor()
      await expect(design.getByRole('radio', { name: /^Custom design/ })).toBeChecked()
      await expect(hosting.getByRole('radio', { name: /pay hosting yearly/ })).toBeChecked()
    } finally {
      await shop.payload.delete({
        collection: 'orders',
        where: { customer: { equals: customer.id } },
      })
      await shop.payload.delete({ collection: 'customers', id: customer.id })
      await shop.cleanup()
    }
  })

  test('unknown and repeated extras in the URL are ignored', async ({ page, request }) => {
    const shop = await shopFixture(request)
    try {
      await shop.settings({ orderingEnabled: true })
      const service = await shop.createService(websiteOrdering())
      const [cms] = service.ordering!.extras!.map((extra) => extra.id!)
      await openOrderPage(page, `/en/services/${service.slug}/order?extras=nope,${cms},${cms},<b>`)
      await expect(page.getByRole('button', { name: /^CMS/ })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      await expect(page.getByRole('button', { name: /^AI chatbot/ })).toHaveAttribute(
        'aria-pressed',
        'false',
      )
      await expect(
        page.getByRole('region', { name: 'Your order' }).getByText('€550', { exact: true }),
      ).toBeVisible()
    } finally {
      await shop.cleanup()
    }
  })

  test('services that cannot be ordered online lead to the quote form', async ({ page, request }) => {
    const shop = await shopFixture(request)
    try {
      await shop.settings({ orderingEnabled: true })
      const quote = await shop.createService({ mode: 'quote' })
      await page.goto(`/en/services/${quote.slug}/order`)
      await expect(page).toHaveURL(new RegExp(`/en/services/${quote.slug}/quote$`))
      await shop.settings({ orderingEnabled: false })
      const closed = await shop.createService(websiteOrdering())
      // The site refreshes its cached settings right after the save; allow that moment.
      await expect
        .poll(
          async () => {
            await page.goto(`/en/services/${closed.slug}/order`)
            return new URL(page.url()).pathname
          },
          { timeout: 5_000 },
        )
        .toBe(`/en/services/${closed.slug}/quote`)
      // A service that sells nothing has neither page.
      const off = await shop.createService({ mode: 'off' })
      expect((await page.goto(`/en/services/${off.slug}/order`))?.status()).toBe(404)
      expect((await page.goto(`/en/services/${off.slug}/quote`))?.status()).toBe(404)
    } finally {
      await shop.cleanup()
    }
  })

  test('a visitor configures without an account, signs in and returns to pay', async ({
    page,
    request,
  }) => {
    test.setTimeout(90_000)
    const shop = await shopFixture(request)
    const password = `Shop login test ${randomUUID()}!`
    const customer = await shop.payload.create({
      collection: 'customers',
      data: {
        email: `e2e-shop-${randomUUID()}@example.test`,
        password,
        firstName: 'Shop',
        lastName: 'Tester',
        businessConfirmedAt: new Date().toISOString(),
        _verified: true,
      },
      disableVerificationEmail: true,
    })
    try {
      await shop.settings({ orderingEnabled: true })
      const service = await shop.createService(websiteOrdering())
      const [cms, chat] = service.ordering!.extras!.map((extra) => extra.id!)
      await page.goto(`/en/services/${service.slug}`)
      await page.getByRole('link', { name: 'Configure and order' }).click()
      await page.getByRole('button', { name: /^CMS/ }).click()
      await page.getByRole('button', { name: /^AI chatbot/ }).click()

      // Signed out: a sign-in step instead of the payment button.
      const step = page.locator('[data-sign-in-step]')
      await expect(step).toContainText('Sign in to order')
      await expect(step).toContainText('Your selection is saved')
      await expect(page.getByRole('button', { name: 'Continue to payment' })).toHaveCount(0)
      await expect(page.getByRole('checkbox', { name: /I order as a business/ })).toHaveCount(0)

      await step.getByRole('link', { name: 'Sign in' }).click()
      await expect(page).toHaveURL(/\/en\/login\?next=/)
      await expect(page.getByRole('status')).toContainText('Your selection is saved')
      await page.getByLabel('Email address').fill(customer.email)
      await page.getByLabel('Password', { exact: true }).fill(password)
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()

      // Back on the same page with the same selection, ready to pay.
      await expect(page).toHaveURL(
        new RegExp(`/en/services/${service.slug}/order\\?extras=${cms}(%2C|,)${chat}$`),
      )
      await expect(page.getByRole('button', { name: /^CMS/ })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      await expect(page.getByRole('button', { name: /^AI chatbot/ })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      await expect(page.locator('[data-sign-in-step]')).toHaveCount(0)
      await page.getByRole('checkbox', { name: /I order as a business/ }).check()
      await page.getByRole('button', { name: 'Continue to payment' }).click()
      if (process.env.STRIPE_SECRET_KEY?.startsWith('sk_test_')) {
        await page.waitForURL(/^https:\/\/checkout\.stripe\.com\//)
      } else {
        await expect(
          page.getByRole('alert').filter({ hasText: "Payment isn't available right now" }),
        ).toBeVisible()
      }
    } finally {
      await shop.payload.delete({
        collection: 'orders',
        where: { customer: { equals: customer.id } },
      })
      await shop.payload.delete({ collection: 'customers', id: customer.id })
      await shop.cleanup()
    }
  })

  test('a new visitor signs up, confirms the email and lands back on the selection', async ({
    page,
    request,
  }) => {
    test.skip(Boolean(process.env.SMTP_HOST), 'Uses the local mail outbox or Mailpit.')
    test.setTimeout(90_000)
    const shop = await shopFixture(request)
    const email = `e2e-shop-signup-${randomUUID()}@example.test`
    const password = 'River Lantern Order Test 26!'
    try {
      await shop.settings({ orderingEnabled: true })
      const service = await shop.createService(websiteOrdering())
      const [cms] = service.ordering!.extras!.map((extra) => extra.id!)
      await openOrderPage(page, `/en/services/${service.slug}/order?extras=${cms}`)
      await page
        .locator('[data-sign-in-step]')
        .getByRole('link', { name: 'Create account' })
        .click()
      await expect(page).toHaveURL(/\/en\/signup\?next=/)
      await expect(page.getByRole('status')).toContainText('Your selection is saved')
      await page.getByLabel('First name').fill('Nora')
      await page.getByLabel('Last name').fill('Neukunde')
      await page.getByLabel('Email address').fill(email)
      await page.getByLabel('Password', { exact: true }).fill(password)
      await page.getByLabel('Confirm password').fill(password)
      await page.getByRole('checkbox', { name: /registering on behalf/ }).check()
      await page.getByRole('button', { name: 'Create account' }).click()
      await expect(page.getByRole('heading', { name: 'Check your inbox' })).toBeVisible()

      await expect
        .poll(() => linkFromMail(email, '/en/verify-email'), { timeout: 20_000 })
        .not.toBe('')
      const verification = await linkFromMail(email, '/en/verify-email')
      expect(new URL(verification).searchParams.get('next')).toBe(
        `/services/${service.slug}/order?extras=${cms}`,
      )
      await page.goto(verification)
      await page.getByRole('button', { name: 'Verify email' }).click()
      await expect(page).toHaveURL(/\/en\/login\?status=verified&next=/)
      await page.getByLabel('Email address').fill(email)
      await page.getByLabel('Password', { exact: true }).fill(password)
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      await expect(page).toHaveURL(
        new RegExp(`/en/services/${service.slug}/order\\?extras=${cms}$`),
      )
      await expect(page.getByRole('button', { name: /^CMS/ })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      await expect(page.getByRole('button', { name: 'Continue to payment' })).toBeVisible()
    } finally {
      await shop.payload.delete({
        collection: 'orders',
        where: { 'customer.email': { equals: email } },
      })
      await shop.payload.delete({ collection: 'customers', where: { email: { equals: email } } })
      await shop.cleanup()
    }
  })

  test('the browser remembers the selection when the visitor comes back', async ({
    page,
    request,
  }) => {
    const shop = await shopFixture(request)
    try {
      await shop.settings({ orderingEnabled: true })
      const service = await shop.createService(websiteOrdering())
      await openOrderPage(page, `/en/services/${service.slug}/order`)
      await page.getByRole('button', { name: /^AI chatbot/ }).click()
      await page.goto('/en/pricing')
      await openOrderPage(page, `/en/services/${service.slug}/order`)
      await expect(page.getByRole('button', { name: /^AI chatbot/ })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      await expect(page).toHaveURL(/\?extras=/)
      await expect(
        page.getByRole('region', { name: 'Your order' }).getByText('€650', { exact: true }),
      ).toBeVisible()
    } finally {
      await shop.cleanup()
    }
  })

  test('a changed offer refreshes the order page instead of charging', async ({
    page,
    request,
  }) => {
    test.setTimeout(60_000)
    const shop = await shopFixture(request)
    const password = `Shop offer test ${randomUUID()}!`
    const customer = await shop.payload.create({
      collection: 'customers',
      data: {
        email: `e2e-offer-${randomUUID()}@example.test`,
        password,
        firstName: 'Offer',
        lastName: 'Tester',
        businessConfirmedAt: new Date().toISOString(),
        _verified: true,
      },
      disableVerificationEmail: true,
    })
    try {
      await shop.settings({ orderingEnabled: true })
      const service = await shop.createService(websiteOrdering())
      const [cms, chat] = service.ordering!.extras!.map((extra) => extra.id!)
      await page.goto('/en/login')
      await page.getByLabel('Email address').fill(customer.email)
      await page.getByLabel('Password', { exact: true }).fill(password)
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      await expect(page).toHaveURL(/\/en\/account$/)
      await openOrderPage(page, `/en/services/${service.slug}/order?extras=${cms},${chat}`)
      await expect(page.getByRole('button', { name: /^AI chatbot/ })).toHaveAttribute(
        'aria-pressed',
        'true',
      )

      await shop.updateService(service.id, {
        ordering: {
          ...service.ordering!,
          extras: service.ordering!.extras!.map((extra) =>
            extra.id === chat ? { ...extra, active: false } : extra,
          ),
        },
      })
      await page.getByRole('checkbox', { name: /I order as a business/ }).check()
      await page.getByRole('button', { name: 'Continue to payment' }).click()
      await expect(
        page.getByRole('alert').filter({ hasText: 'This offer has just changed' }),
      ).toBeVisible()
      await expect(page.getByRole('button', { name: /^AI chatbot/ })).toHaveCount(0)
      await expect(
        page.getByRole('region', { name: 'Your order' }).getByText('€550', { exact: true }),
      ).toBeVisible()
    } finally {
      await shop.payload.delete({
        collection: 'orders',
        where: { customer: { equals: customer.id } },
      })
      await shop.payload.delete({ collection: 'customers', id: customer.id })
      await shop.cleanup()
    }
  })

  test('a removed answer or plan refreshes the order page instead of breaking it', async ({
    page,
    request,
  }) => {
    test.setTimeout(60_000)
    const shop = await shopFixture(request)
    const password = `Shop stale answer test ${randomUUID()}!`
    const customer = await shop.payload.create({
      collection: 'customers',
      data: {
        email: `e2e-stale-${randomUUID()}@example.test`,
        password,
        firstName: 'Stale',
        lastName: 'Tester',
        businessConfirmedAt: new Date().toISOString(),
        _verified: true,
      },
      disableVerificationEmail: true,
    })
    try {
      await shop.settings({ orderingEnabled: true, vatRate: '0' })
      const service = await shop.createService({
        ...websiteOrdering(),
        questions: projectQuestions(),
        maintenancePrice: 5000,
        maintenancePlusPrice: 20000,
      })
      await page.goto('/en/login')
      await page.getByLabel('Email address').fill(customer.email)
      await page.getByLabel('Password', { exact: true }).fill(password)
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      await expect(page).toHaveURL(/\/en\/account$/)
      await openOrderPage(page, `/en/services/${service.slug}/order`)
      const design = page.getByRole('group', { name: 'Design' })
      await design.getByRole('radio', { name: /^Custom design/ }).check()
      await page.getByRole('group', { name: 'Domain and hosting' }).getByRole('radio', { name: /pay hosting yearly/ }).check()
      await page.getByRole('radio', { name: /^Maintenance Plus/ }).check()

      // While the page is open, the owner replaces "Custom design" and drops Maintenance Plus.
      const [designQuestion, hostingQuestion] = service.ordering!.questions!
      await shop.updateService(service.id, {
        ordering: {
          ...service.ordering!,
          maintenancePlusPrice: null,
          questions: [
            {
              ...designQuestion,
              answers: [designQuestion.answers![0], { label: 'Premium design', price: 120000 }],
            },
            hostingQuestion,
          ],
        },
      })
      await page.getByRole('checkbox', { name: /I order as a business/ }).check()
      await page.getByRole('button', { name: 'Continue to payment' }).click()
      await expect(
        page.getByRole('alert').filter({ hasText: 'This offer has just changed' }),
      ).toBeVisible()
      // The refreshed offer: the removed choices are gone, the rest is kept.
      await expect(design.getByRole('radio', { name: /^Premium design/ })).not.toBeChecked()
      await expect(design.getByRole('radio', { name: /^Custom design/ })).toHaveCount(0)
      await expect(
        page.getByRole('group', { name: 'Domain and hosting' }).getByRole('radio', { name: /pay hosting yearly/ }),
      ).toBeChecked()
      await expect(page.getByRole('radio', { name: /^Maintenance Plus/ })).toHaveCount(0)
      await expect(page.getByRole('radio', { name: /^No maintenance/ })).toBeChecked()
      const summary = page.getByRole('region', { name: 'Your order' })
      await expect(summary).not.toContainText('Custom design')
      await expect(summary.getByText('€200', { exact: true }).first()).toBeVisible()
    } finally {
      await shop.payload.delete({
        collection: 'orders',
        where: { customer: { equals: customer.id } },
      })
      await shop.payload.delete({ collection: 'customers', id: customer.id })
      await shop.cleanup()
    }
  })
})
