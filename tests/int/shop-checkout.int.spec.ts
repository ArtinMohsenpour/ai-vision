// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { localizedPath } from '@/i18n/routing'
import { orderPath } from '@/lib/pages'
import { createCheckout } from '@/lib/shop/checkout'
import { orderTarget } from '@/lib/shop/maintenance'
import { stripeGateway, type CheckoutSessionInput, type StripeGateway } from '@/lib/shop/stripe'
import config from '@/payload.config'
import type { Customer, Order, Service, ShopSetting } from '@/payload-types'

let payload: Payload
let customer: Customer
let other: Customer
let service: Service
/** A service with order questions (design, hosting). */
let questioned: Service
let previousSettings: ShopSetting
const stamp = randomUUID().slice(0, 8)
const origin = 'http://localhost:3000'

function fakeStripe() {
  const sessions: { input: CheckoutSessionInput; key: string }[] = []
  const closed: string[] = []
  const gateway: StripeGateway = {
    async ensureCustomer({ customerId, existing }) {
      return existing ?? `cus_test_${customerId}`
    },
    async createCheckoutSession(input, key) {
      sessions.push({ input, key })
      const id = `cs_test_${stamp}_${sessions.length}`
      return { id, url: `https://checkout.stripe.com/c/pay/${id}`, expiresAt: input.expiresAt }
    },
    async expireCheckoutSession(id) {
      closed.push(id)
    },
  }
  return { gateway, sessions, closed }
}

const customerData = (label: string) => ({
  email: `shop-checkout-${label}-${stamp}@example.test`,
  password: `Shop checkout password ${stamp}!`,
  firstName: 'Test',
  lastName: `Customer ${label}`,
  businessConfirmedAt: new Date().toISOString(),
  _verified: true,
})

const extraIds = () => service.ordering!.extras!.map((extra) => extra.id!)

async function settings(data: Partial<ShopSetting>) {
  await payload.updateGlobal({ slug: 'shop-settings', data })
}

async function order(id: number) {
  return payload.findByID({ collection: 'orders', id, depth: 0 })
}

async function newOrderId() {
  const { docs } = await payload.find({
    collection: 'orders',
    where: { customer: { equals: customer.id } },
    sort: '-createdAt',
    limit: 1,
    depth: 0,
  })
  return docs[0]?.id
}

describe('checkout', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    previousSettings = await payload.findGlobal({ slug: 'shop-settings' })
    customer = await payload.create({ collection: 'customers', data: customerData('a') })
    other = await payload.create({ collection: 'customers', data: customerData('b') })
    service = await payload.create({
      collection: 'services',
      data: {
        slug: `shop-checkout-${stamp}`,
        sortOrder: 900,
        title: 'Website',
        summary: 'Checkout test service.',
        ordering: {
          mode: 'order',
          baseName: 'Simple website',
          basePrice: 20000,
          baseDays: 7,
          extras: [
            { title: 'CMS', price: 35000, days: 5, maintenanceSurcharge: 2000 },
            { title: 'AI chatbot', price: 45000, days: 4 },
          ],
          maintenancePrice: 5000,
          maintenancePlusPrice: 20000,
          maintenancePlusHours: 2,
        },
        _status: 'published',
      },
    })
    questioned = await payload.create({
      collection: 'services',
      data: {
        slug: `shop-checkout-questions-${stamp}`,
        sortOrder: 901,
        title: 'Website with questions',
        summary: 'Checkout test service with order questions.',
        ordering: {
          mode: 'order',
          baseName: 'Simple website',
          basePrice: 20000,
          baseDays: 7,
          maintenancePrice: 5000,
          questions: [
            {
              question: 'Design',
              answers: [
                { label: 'Simple design' },
                { label: 'Custom design', price: 90000, days: 5 },
              ],
            },
            {
              question: 'Domain and hosting',
              isHosting: true,
              answers: [
                { label: "I'll take care of it" },
                { label: 'Hosting monthly', recurringPrice: 1500, interval: 'month' },
                { label: 'Hosting yearly', recurringPrice: 15000, interval: 'year' },
              ],
            },
          ],
          extras: [{ title: 'CMS', price: 35000, days: 5 }],
        },
        _status: 'published',
      },
    })
  })

  beforeEach(async () => {
    await settings({ orderingEnabled: true, vatRate: '19' })
  })

  afterAll(async () => {
    await payload.delete({
      collection: 'orders',
      where: { customer: { in: [customer.id, other.id] } },
    })
    await payload.delete({
      collection: 'customers',
      where: { id: { in: [customer.id, other.id] } },
    })
    await payload.delete({ collection: 'services', id: service.id })
    await payload.delete({ collection: 'services', id: questioned.id })
    await settings({
      orderingEnabled: previousSettings.orderingEnabled,
      vatRate: previousSettings.vatRate,
    })
  })

  const start = (stripe: StripeGateway, ids: string[], termsAccepted = true) =>
    createCheckout(
      { payload, stripe },
      {
        customer,
        locale: 'en',
        origin,
        kind: 'new',
        slug: service.slug,
        extraIds: ids,
        termsAccepted,
      },
    )

  describe('order questions', () => {
    const ids = () => {
      const [design, hosting] = questioned.ordering!.questions!
      return {
        design: design.id!,
        simple: design.answers![0].id!,
        custom: design.answers![1].id!,
        hosting: hosting.id!,
        monthly: hosting.answers![1].id!,
        yearly: hosting.answers![2].id!,
        cms: questioned.ordering!.extras![0].id!,
      }
    }
    const startQuestioned = (
      stripe: StripeGateway,
      answers: Record<string, string>,
      billing: { maintenance?: 'basic'; maintenanceAuthorized?: boolean; authorizedMonthly?: number } = {},
    ) =>
      createCheckout(
        { payload, stripe },
        {
          customer,
          locale: 'en',
          origin,
          kind: 'new',
          slug: questioned.slug,
          extraIds: [ids().cms],
          answers,
          termsAccepted: true,
          ...billing,
        },
      )

    it('saves every answer on the order and charges only one-off answers', async () => {
      const { design, custom, hosting, yearly, cms } = ids()
      const { gateway, sessions } = fakeStripe()
      const result = await startQuestioned(gateway, { [design]: custom, [hosting]: yearly })
      expect(result).toEqual({ url: expect.stringContaining('https://checkout.stripe.com/') })
      // Base, custom design, CMS and VAT on €1,450; the yearly hosting is not charged now.
      expect(sessions[0].input.lines).toEqual([
        { name: 'Simple website', amount: 20000 },
        { name: 'Custom design', amount: 90000 },
        { name: 'CMS', amount: 35000 },
        { name: expect.stringContaining('VAT'), amount: 27550 },
      ])
      const saved = await order(sessions[0].input.reference.id)
      expect(saved.snapshot).toMatchObject({ total: 172550, deliveryDays: 7 + 5 + 5 })
      expect(saved.snapshot).toMatchObject({ hostingYearly: 15000, hostingMonthly: null })
      expect(sessions[0].input.saveForMaintenance).toBe(false)
      expect(orderTarget(saved).offer).toBeNull()
      expect(saved.snapshot.extras?.map((extra) => extra.extraId)).toEqual([cms])
      expect(
        saved.snapshot.answers?.map(({ id: _id, ...answer }) => answer),
      ).toEqual([
        {
          questionId: design,
          question: 'Design',
          answerId: custom,
          answer: 'Custom design',
          price: 90000,
          days: 5,
          recurringPrice: null,
          recurringInterval: null,
        },
        {
          questionId: hosting,
          question: 'Domain and hosting',
          answerId: yearly,
          answer: 'Hosting yearly',
          price: 0,
          days: 0,
          recurringPrice: 15000,
          recurringInterval: 'year',
        },
      ])
      const cancel = new URL(sessions[0].input.cancelUrl)
      expect(cancel.searchParams.get('extras')).toBe(cms)
      expect(cancel.searchParams.get('answers')).toBe(`${design}:${custom},${hosting}:${yearly}`)
    })

    it('authorizes hosting alone or combined with maintenance at the frozen gross monthly total', async () => {
      const { design, simple, hosting, monthly } = ids()
      const answers = { [design]: simple, [hosting]: monthly }
      const { gateway, sessions } = fakeStripe()
      expect(await startQuestioned(gateway, answers, {
        maintenance: 'basic', maintenanceAuthorized: true, authorizedMonthly: 5950,
      })).toEqual({ error: 'offerChanged' })
      expect(sessions).toHaveLength(0)
      await startQuestioned(gateway, answers, { maintenanceAuthorized: true, authorizedMonthly: 1785 })
      await startQuestioned(gateway, answers, {
        maintenance: 'basic', maintenanceAuthorized: true, authorizedMonthly: 7735,
      })
      const [standalone, combined] = await Promise.all(sessions.map(({ input }) => order(input.reference.id)))
      for (const { input } of sessions) {
        expect(input.saveForMaintenance).toBe(true)
        expect(input.lines.reduce((sum, line) => sum + line.amount, 0)).toBe(65450)
      }
      expect(standalone.snapshot).toMatchObject({ hostingMonthly: 1500, hostingYearly: null })
      expect(standalone.maintenanceBilling).toMatchObject({ status: 'authorized', monthlyNet: 1500 })
      expect(orderTarget(standalone).offer).toMatchObject({ plan: 'hosting', net: 1500, total: 1785 })
      expect(combined.snapshot).toMatchObject({ hostingMonthly: 1500, maintenanceMonthly: 5000 })
      expect(combined.maintenanceBilling).toMatchObject({ status: 'authorized', plan: 'basic', monthlyNet: 6500 })
      expect(orderTarget(combined).offer).toMatchObject({ plan: 'basic', net: 6500, total: 7735 })
      expect(orderTarget(combined).canStart).toBe(false)
    })

    it('reports a changed offer when a question is unanswered or an answer no longer exists', async () => {
      const { design, custom, hosting } = ids()
      const before = await newOrderId()
      expect(await startQuestioned(fakeStripe().gateway, { [design]: custom })).toEqual({
        error: 'offerChanged',
      })
      expect(
        await startQuestioned(fakeStripe().gateway, { [design]: custom, [hosting]: 'removed' }),
      ).toEqual({ error: 'offerChanged' })
      expect(await newOrderId()).toBe(before)
    })
  })

  it('saves the chosen maintenance plan on the order without charging it', async () => {
    const { gateway, sessions } = fakeStripe()
    const result = await createCheckout(
      { payload, stripe: gateway },
      {
        customer,
        locale: 'en',
        origin,
        kind: 'new',
        slug: service.slug,
        extraIds: extraIds(),
        maintenance: 'basic',
        termsAccepted: true,
      },
    )
    expect(result).toEqual({ url: expect.stringContaining('https://checkout.stripe.com/') })
    // The Stripe payment covers the one-off order only (base + extras + VAT).
    expect(sessions[0].input.lines.reduce((sum, line) => sum + line.amount, 0)).toBe(119000)
    const saved = await order((await newOrderId())!)
    // Basic plan: €50 plus the CMS add-on (€20); the chatbot has none.
    expect(saved.snapshot).toMatchObject({ maintenancePlan: 'basic', maintenanceMonthly: 7000 })
    expect(sessions[0].input.cancelUrl).toContain('maintenance=basic')

    await createCheckout(
      { payload, stripe: fakeStripe().gateway },
      {
        customer,
        locale: 'en',
        origin,
        kind: 'new',
        slug: service.slug,
        extraIds: [],
        maintenance: 'plus',
        termsAccepted: true,
      },
    )
    expect((await order((await newOrderId())!)).snapshot).toMatchObject({
      maintenancePlan: 'plus',
      maintenanceMonthly: 20000,
      maintenancePlusHours: 2,
    })
  })

  it('reports a changed offer when the chosen plan is no longer offered', async () => {
    await payload.update({
      collection: 'services',
      id: service.id,
      data: { ordering: { maintenancePlusPrice: null } },
    })
    try {
      const before = await newOrderId()
      const result = await createCheckout(
        { payload, stripe: fakeStripe().gateway },
        {
          customer,
          locale: 'en',
          origin,
          kind: 'new',
          slug: service.slug,
          extraIds: [],
          maintenance: 'plus',
          termsAccepted: true,
        },
      )
      expect(result).toEqual({ error: 'offerChanged' })
      expect(await newOrderId()).toBe(before)
    } finally {
      await payload.update({
        collection: 'services',
        id: service.id,
        data: { ordering: { maintenancePlusPrice: 20000 } },
      })
    }
  })

  it('creates an order with a snapshot and opens a session at server prices', async () => {
    const { gateway, sessions } = fakeStripe()
    const result = await start(gateway, [extraIds()[0]])
    expect(result).toEqual({ url: expect.stringContaining('https://checkout.stripe.com/') })
    expect(sessions[0].input.lines.map((line) => line.amount)).toEqual([20000, 35000, 10450])
    expect(sessions[0].input).toMatchObject({
      kind: 'full',
      locale: 'en',
      stripeCustomerId: `cus_test_${customer.id}`,
    })
    const created = await order(sessions[0].input.reference.id)
    expect(created).toMatchObject({
      status: 'awaiting_payment',
      paymentStatus: 'unpaid',
      locale: 'en',
    })
    expect(created.snapshot.total).toBe(65450)
    expect(created.snapshot.extras?.map((extra) => extra.title)).toEqual(['CMS'])
    expect(created.termsAcceptedAt).toBeTruthy()
    expect(created.payments?.[0]).toMatchObject({ kind: 'full', status: 'open', amount: 65450 })
    expect(sessions[0].input.successUrl).toBe(
      `${origin}/en/account/orders/${created.id}?checkout=return`,
    )
    expect(sessions[0].input.cancelUrl).toBe(
      `${origin}/en/services/${service.slug}/order?extras=${extraIds()[0]}`,
    )
    const stored = await payload.findByID({ collection: 'customers', id: customer.id })
    expect(stored.stripeCustomerId).toBe(`cus_test_${customer.id}`)
  })

  it('sends German customers back to the German order page when they cancel', async () => {
    const { gateway, sessions } = fakeStripe()
    await createCheckout(
      { payload, stripe: gateway },
      {
        customer,
        locale: 'de',
        origin,
        kind: 'new',
        slug: service.slug,
        extraIds: [],
        termsAccepted: true,
      },
    )
    const created = await order(sessions[0].input.reference.id)
    expect(sessions[0].input.cancelUrl).toBe(
      `${origin}${localizedPath('de', orderPath(service.slug))}`,
    )
    expect(sessions[0].input.cancelUrl).toBe(`${origin}/leistungen/${service.slug}/order`)
    expect(sessions[0].input.successUrl).toBe(
      `${origin}/account/orders/${created.id}?checkout=return`,
    )
  })

  it('uses the current published price after an admin change', async () => {
    const [cms, chat] = service.ordering!.extras!
    await payload.update({
      collection: 'services',
      id: service.id,
      data: {
        ordering: { ...service.ordering!, extras: [{ ...cms, price: 39900 }, chat] },
        _status: 'published',
      },
    })
    try {
      const { gateway, sessions } = fakeStripe()
      await start(gateway, [cms.id!])
      expect(sessions[0].input.lines[1].amount).toBe(39900)
    } finally {
      await payload.update({
        collection: 'services',
        id: service.id,
        data: { ordering: service.ordering!, _status: 'published' },
      })
    }
  })

  it('refuses inactive or removed extras and closed services', async () => {
    const { gateway, sessions } = fakeStripe()
    expect(await start(gateway, ['not-an-extra'])).toEqual({ error: 'offerChanged' })
    const [cms, chat] = service.ordering!.extras!
    await payload.update({
      collection: 'services',
      id: service.id,
      data: {
        ordering: { ...service.ordering!, extras: [cms, { ...chat, active: false }] },
        _status: 'published',
      },
    })
    try {
      expect(await start(gateway, [chat.id!])).toEqual({ error: 'offerChanged' })
    } finally {
      await payload.update({
        collection: 'services',
        id: service.id,
        data: { ordering: service.ordering!, _status: 'published' },
      })
    }
    await settings({ orderingEnabled: false })
    expect(await start(gateway, [])).toEqual({ error: 'orderingClosed' })
    expect(sessions).toHaveLength(0)
  })

  it('reports a changed offer even when Stripe is not configured', async () => {
    const before = await newOrderId()
    const result = await createCheckout(
      { payload, stripe: null },
      {
        customer,
        locale: 'en',
        origin,
        kind: 'new',
        slug: service.slug,
        extraIds: ['gone'],
        termsAccepted: true,
      },
    )
    expect(result).toEqual({ error: 'offerChanged' })
    expect(
      await createCheckout(
        { payload, stripe: null },
        {
          customer,
          locale: 'en',
          origin,
          kind: 'new',
          slug: service.slug,
          extraIds: [],
          termsAccepted: true,
        },
      ),
    ).toEqual({ error: 'unavailable' })
    expect(await newOrderId()).toBe(before)
  })

  it('requires the terms checkbox and creates no order without it', async () => {
    const before = await newOrderId()
    const { gateway } = fakeStripe()
    expect(await start(gateway, [], false)).toEqual({ error: 'termsRequired' })
    expect(await newOrderId()).toBe(before)
  })

  it('charges only the deposit', async () => {
    await payload.update({
      collection: 'services',
      id: service.id,
      data: { ordering: { ...service.ordering!, depositPercent: 30 }, _status: 'published' },
    })
    try {
      const { gateway, sessions } = fakeStripe()
      await start(gateway, [extraIds()[0]])
      expect(sessions[0].input.kind).toBe('deposit')
      expect(sessions[0].input.lines.map((line) => line.amount)).toEqual([16500, 3135])
      const created = await order(sessions[0].input.reference.id)
      expect(created.payments?.[0]).toMatchObject({ kind: 'deposit', amount: 19635 })
    } finally {
      await payload.update({
        collection: 'services',
        id: service.id,
        data: { ordering: service.ordering!, _status: 'published' },
      })
    }
  })

  it('charges a repeated extra once', async () => {
    const { gateway, sessions } = fakeStripe()
    const [cms] = extraIds()
    // An earlier test ordered the same with this customer; without its open payment page the
    // repeated checkout is a new order.
    await payload.delete({
      collection: 'orders',
      where: { customer: { equals: customer.id } },
      context: { shopSystem: true },
    })
    await start(gateway, [cms, cms])
    expect(sessions[0].input.lines.map((line) => line.amount)).toEqual([20000, 35000, 10450])
  })

  describe('balance', () => {
    async function depositOrder(owner: Customer, requested: boolean) {
      const created: Order = await payload.create({
        collection: 'orders',
        data: {
          customer: owner.id,
          locale: 'en',
          status: 'awaiting_payment',
          snapshot: {
            serviceTitle: 'Website',
            serviceSlug: service.slug,
            subtotal: 55000,
            vatRate: 19,
            vat: 10450,
            total: 65450,
            depositPercent: 30,
            depositNet: 16500,
          },
          payments: [
            {
              kind: 'deposit',
              status: 'paid',
              amount: 19635,
              refunded: 0,
              checkoutSessionId: `cs_test_dep_${stamp}`,
            },
          ],
        },
        overrideAccess: true,
        context: { shopSystem: true },
      })
      if (!requested) return created
      return payload.update({
        collection: 'orders',
        id: created.id,
        data: { balanceRequested: true },
      })
    }

    const pay = (stripe: StripeGateway, orderId: number, owner = customer) =>
      createCheckout(
        { payload, stripe },
        { customer: owner, locale: 'en', origin, kind: 'balance', orderId },
      )

    it("needs a requested balance on the customer's own order", async () => {
      const { gateway, sessions } = fakeStripe()
      const notRequested = await depositOrder(customer, false)
      expect(await pay(gateway, notRequested.id)).toEqual({ error: 'nothingDue' })
      const requested = await depositOrder(customer, true)
      expect(await pay(gateway, requested.id, other)).toEqual({ error: 'notFound' })
      expect(await pay(gateway, 99_999_999)).toEqual({ error: 'notFound' })
      expect(await pay(gateway, requested.id)).toEqual({ url: expect.any(String) })
      expect(sessions).toHaveLength(1)
      expect(sessions[0].input.kind).toBe('balance')
      expect(sessions[0].input.lines).toEqual([
        { name: `Remaining balance · ${requested.number}`, amount: 65450 - 19635 },
      ])
    })

    it('reuses an open balance session and uses a new key after it expires', async () => {
      const { gateway, sessions } = fakeStripe()
      const requested = await depositOrder(customer, true)
      const first = await pay(gateway, requested.id)
      expect(await pay(gateway, requested.id)).toEqual(first)
      expect(sessions).toHaveLength(1)
      const current = await order(requested.id)
      await payload.update({
        collection: 'orders',
        id: requested.id,
        data: {
          payments: current.payments!.map((payment) =>
            payment.kind === 'balance' ? { ...payment, status: 'expired' } : payment,
          ),
        },
        overrideAccess: true,
        context: { shopSystem: true },
      })
      await pay(gateway, requested.id)
      expect(sessions).toHaveLength(2)
      expect(sessions[1].key).not.toBe(sessions[0].key)
    })

    it('never charges an old amount after a bank transfer was recorded', async () => {
      const { gateway, sessions, closed } = fakeStripe()
      const requested = await depositOrder(customer, true)
      const first = await pay(gateway, requested.id)
      await payload.update({
        collection: 'orders',
        id: requested.id,
        data: {
          manualPayments: [
            { amount: 5000, method: 'bank_transfer', date: new Date().toISOString() },
          ],
        },
      })
      const second = await pay(gateway, requested.id)
      expect(second).not.toEqual(first)
      expect(closed).toEqual([(await order(requested.id)).payments![1].checkoutSessionId])
      expect(sessions[1].input.lines[0].amount).toBe(65450 - 19635 - 5000)
      expect((await order(requested.id)).payments!.map(({ status }) => status)).toEqual([
        'paid',
        'expired',
        'open',
      ])
    })

    it('opens no second payment while a bank payment is processing', async () => {
      const { gateway, sessions } = fakeStripe()
      const requested = await depositOrder(customer, true)
      await pay(gateway, requested.id)
      const current = await order(requested.id)
      await payload.update({
        collection: 'orders',
        id: requested.id,
        data: {
          payments: current.payments!.map((payment) =>
            payment.kind === 'balance' ? { ...payment, status: 'pending' } : payment,
          ),
        },
        overrideAccess: true,
        context: { shopSystem: true },
      })
      expect(await pay(gateway, requested.id)).toEqual({ error: 'nothingDue' })
      expect(sessions).toHaveLength(1)
    })

    it('opens one payment page for two simultaneous clicks', async () => {
      const { gateway, sessions } = fakeStripe()
      const requested = await depositOrder(customer, true)
      const [first, second] = await Promise.all([
        pay(gateway, requested.id),
        pay(gateway, requested.id),
      ])
      expect(second).toEqual(first)
      expect(sessions).toHaveLength(1)
      expect((await order(requested.id)).payments).toHaveLength(2)
    })
  })

  it('refuses live keys', () => {
    const previous = process.env.STRIPE_SECRET_KEY
    try {
      process.env.STRIPE_SECRET_KEY = 'sk_live_not_allowed'
      expect(stripeGateway()).toBeNull()
      delete process.env.STRIPE_SECRET_KEY
      expect(stripeGateway()).toBeNull()
      process.env.STRIPE_SECRET_KEY = 'sk_test_example'
      expect(stripeGateway()).not.toBeNull()
    } finally {
      if (previous === undefined) delete process.env.STRIPE_SECRET_KEY
      else process.env.STRIPE_SECRET_KEY = previous
    }
  })
})
