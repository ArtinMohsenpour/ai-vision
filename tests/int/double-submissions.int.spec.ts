// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const request = vi.hoisted(() => ({ headers: new Headers({ origin: 'http://localhost:3000' }) }))
vi.mock('next/headers', () => ({ headers: async () => request.headers }))
vi.mock('@/lib/enquiry-assistant/request', () => ({ deferEnquiryDraft: async () => undefined }))

import config from '@/payload.config'
import { createCheckout } from '@/lib/shop/checkout'
import { reserveMaintenance } from '@/lib/shop/maintenance-catalog'
import { createQuoteRequest } from '@/lib/shop/quote-request'
import type { CheckoutSessionInput, StripeGateway } from '@/lib/shop/stripe'
import { submitEnquiry } from '@/lib/website/contact-action'
import type { Customer, DiscountCode, MaintenancePlan, Service, ShopSetting } from '@/payload-types'

/* Every action is sent several times at the same moment and must take effect only once. */

let payload: Payload
let customer: Customer
let other: Customer
let service: Service
let asking: Service
let plan: MaintenancePlan
let code: DiscountCode
let previous: ShopSetting
const stamp = randomUUID().slice(0, 8)
const system = { overrideAccess: true, context: { shopSystem: true } } as const

const person = (label: string) => ({
  email: `double-${label}-${stamp}@example.test`,
  password: `Double submission ${stamp}!`,
  firstName: 'Test',
  lastName: `Kunde ${label}`,
  businessConfirmedAt: new Date().toISOString(),
  _verified: true,
})

function fakeStripe() {
  const sessions: CheckoutSessionInput[] = []
  const gateway: StripeGateway = {
    ensureCustomer: async ({ customerId, existing }) => existing ?? `cus_double_${customerId}`,
    async createCheckoutSession(input) {
      sessions.push(input)
      await new Promise((resolve) => setTimeout(resolve, 60))
      const id = `cs_double_${stamp}_${randomUUID().slice(0, 6)}`
      return { id, url: `https://checkout.stripe.com/c/pay/${id}`, expiresAt: input.expiresAt }
    },
    expireCheckoutSession: async () => {},
  }
  return { gateway, sessions }
}

const order = (stripe: StripeGateway, who: Customer, extra: Record<string, unknown> = {}) =>
  createCheckout(
    { payload, stripe },
    {
      kind: 'new',
      customer: who,
      locale: 'de',
      origin: 'http://localhost:3000',
      slug: service.slug,
      extraIds: [],
      termsAccepted: true,
      ...extra,
    },
  )

const count = async (collection: 'orders' | 'quote-requests' | 'maintenance-enrollments', who = customer) =>
  (await payload.count({ collection, where: { customer: { equals: who.id } } })).totalDocs

const together = <T>(times: number, run: () => Promise<T>) =>
  Promise.all(Array.from({ length: times }, run))

describe('double submissions', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    previous = await payload.findGlobal({ slug: 'shop-settings' })
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: { orderingEnabled: true, vatRate: '19' },
    })
    customer = await payload.create({ collection: 'customers', data: person('a') })
    other = await payload.create({ collection: 'customers', data: person('b') })
    service = await payload.create({
      collection: 'services',
      data: {
        slug: `double-${stamp}`,
        sortOrder: 950,
        title: 'Double test',
        summary: 'Test service.',
        ordering: {
          mode: 'order',
          baseName: 'Base',
          basePrice: 20000,
          baseDays: 5,
          extras: [{ title: 'CMS', price: 10000, days: 1 }],
        },
        _status: 'published',
      },
    })
    asking = await payload.create({
      collection: 'services',
      data: {
        slug: `double-asking-${stamp}`,
        sortOrder: 951,
        title: 'Double test with a question',
        summary: 'Test service.',
        ordering: {
          mode: 'quote',
          baseName: 'Base',
          basePrice: 20000,
          baseDays: 5,
          questions: [{ question: 'Size', answers: [{ label: 'Small' }, { label: 'Large' }] }],
        },
        _status: 'published',
      },
    })
    plan = await payload.create({
      collection: 'maintenance-plans',
      data: { title: `Plan ${stamp}`, monthlyNet: 5000, availableOnline: true },
    })
    const day = 86_400_000
    code = await payload.create({
      collection: 'discount-codes',
      data: {
        code: `DBL${stamp.toUpperCase()}`,
        percent: 10,
        usage: 'single',
        active: true,
        startsAt: new Date(Date.now() - day).toISOString(),
        endsAt: new Date(Date.now() + day).toISOString(),
      },
    })
  })

  afterAll(async () => {
    // First, and also after a setup that failed halfway.
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: { orderingEnabled: previous.orderingEnabled, vatRate: previous.vatRate },
    })
    const both = { customer: { in: [customer.id, other.id] } }
    await payload.delete({ collection: 'orders', where: both, ...system })
    await payload.delete({ collection: 'quote-requests', where: both, ...system })
    await payload.delete({ collection: 'maintenance-enrollments', where: both, ...system })
    await payload.delete({ collection: 'discount-codes', id: code.id })
    await payload.delete({ collection: 'maintenance-plans', id: plan.id })
    await payload.delete({ collection: 'customers', where: { email: { like: `-${stamp}@example.test` } } })
    await payload.delete({ collection: 'services', where: { id: { in: [service.id, asking.id] } } })
    await payload.delete({
      collection: 'form-submissions',
      where: { email: { like: `-${stamp}@example.test` } },
    })
  })

  it('opens one order and one payment page for the same checkout', async () => {
    const { gateway, sessions } = fakeStripe()
    const results = await together(4, () => order(gateway, customer))
    expect(new Set(results.map((result) => ('url' in result ? result.url : result.error))).size).toBe(1)
    expect(sessions).toHaveLength(1)
    expect(await count('orders')).toBe(1)
    // Coming back from Stripe and ordering the same again continues the open payment.
    expect(await order(gateway, customer)).toEqual(results[0])
    // Another selection or another customer is another order.
    const extra = service.ordering!.extras![0].id!
    expect(await order(gateway, customer, { extraIds: [extra] })).not.toEqual(results[0])
    expect(await order(gateway, other)).not.toEqual(results[0])
    expect(await count('orders')).toBe(2)
  })

  it('gives a single-use code to one of two customers', async () => {
    const { gateway } = fakeStripe()
    const results = await Promise.all([
      order(gateway, customer, { discountCode: code.code }),
      order(gateway, other, { discountCode: code.code }),
    ])
    expect(results.filter((result) => 'url' in result)).toHaveLength(1)
    expect(results.filter((result) => 'error' in result && result.error === 'discountUsed')).toHaveLength(1)
  })

  it('creates one account for one address', async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 4 }, () =>
        payload.create({ collection: 'customers', data: person('same'), disableVerificationEmail: true }),
      ),
    )
    expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1)
  })

  it('stores one quote request for the same text', async () => {
    const send = (description = 'Wir brauchen eine neue Website für unser Café.') =>
      createQuoteRequest(payload, { customer, locale: 'de', slug: service.slug, answers: {}, description })
    const results = await together(3, () => send())
    expect(new Set(results.map((result) => ('id' in result ? result.id : result.error))).size).toBe(1)
    expect(await count('quote-requests')).toBe(1)
    await send('Eine andere Anfrage mit einem anderen Text dazu.')
    expect(await count('quote-requests')).toBe(2)
  })

  it('keeps a quote request sent again with a corrected answer', async () => {
    const question = asking.ordering!.questions![0]
    const send = (answer: number) =>
      createQuoteRequest(payload, {
        customer: other,
        locale: 'de',
        slug: asking.slug,
        answers: { [question.id!]: question.answers![answer].id! },
        description: 'Wir brauchen eine neue Website für unser Café.',
      })
    const small = await send(0)
    expect(await send(0)).toEqual(small)
    expect(await send(1)).not.toEqual(small)
    expect(await count('quote-requests', other)).toBe(2)
  })

  it('reserves one maintenance subscription for the same plan', async () => {
    const ids = await together(4, () => reserveMaintenance(payload, customer.id, 'de', plan.id, 5950))
    expect(new Set(ids).size).toBe(1)
    expect(ids[0]).toBeTruthy()
    expect(await count('maintenance-enrollments')).toBe(1)
  })

  it('stores one contact enquiry for the same text', async () => {
    const send = async () => {
      const form = new FormData()
      const fields = {
        name: 'Ada',
        email: `double-contact-${stamp}@example.test`,
        topic: 'project',
        message: `Bitte rufen Sie mich nicht an, sondern schreiben Sie. ${stamp}`,
      }
      for (const [key, value] of Object.entries(fields)) form.set(key, value)
      return (await submitEnquiry('de', form)).status
    }
    expect(await together(3, send)).toEqual(['sent', 'sent', 'sent'])
    const { totalDocs } = await payload.count({
      collection: 'form-submissions',
      where: { email: { equals: `double-contact-${stamp}@example.test` } },
    })
    expect(totalDocs).toBe(1)
  })
})
