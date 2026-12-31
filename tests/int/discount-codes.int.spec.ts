// @vitest-environment node
import { sql } from '@payloadcms/db-postgres'
import { randomUUID } from 'node:crypto'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { createBillCheckout } from '@/lib/shop/bill-checkout'
import { billTotals } from '@/lib/shop/bill-pricing'
import { createCheckout } from '@/lib/shop/checkout'
import {
  berlinDay,
  discountAmount,
  discountWindow,
  normalizeDiscountCode,
} from '@/lib/shop/discount'
import { checkDiscountCode } from '@/lib/shop/discount-codes'
import { chargeFor, quoteOrder } from '@/lib/shop/pricing'
import type { CheckoutSessionInput, StripeGateway } from '@/lib/shop/stripe'
import type { OrderingConfig } from '@/lib/shop/types'
import config from '@/payload.config'
import type {
  Bill,
  Customer,
  DiscountCode,
  Order,
  Service,
  ShopSetting,
  User,
} from '@/payload-types'

let payload: Payload
let admin: User
let customerA: Customer
let customerB: Customer
let website: Service
let app: Service
let previousSettings: ShopSetting
const stamp = randomUUID().slice(0, 6).toUpperCase()
const origin = 'http://localhost:3000'
const codes: number[] = []
const bills: number[] = []

const DAY = 24 * 60 * 60 * 1000
/** Noon UTC on a day relative to today, as the admin's day picker stores dates. */
const day = (offset: number) => {
  const date = new Date(Date.now() + offset * DAY)
  date.setUTCHours(12, 0, 0, 0)
  return date.toISOString()
}

const system = { overrideAccess: true, context: { shopSystem: true } } as const
const asAdmin = () => ({ user: { ...admin, collection: 'users' as const }, overrideAccess: false })
const asCustomer = (customer: Customer) => ({
  user: { ...customer, collection: 'customers' as const },
  overrideAccess: false,
})

function fakeStripe() {
  const sessions: { input: CheckoutSessionInput; key: string }[] = []
  const expired: string[] = []
  const gateway: StripeGateway = {
    async ensureCustomer({ customerId, existing }) {
      return existing ?? `cus_test_${customerId}`
    },
    async createCheckoutSession(input, key) {
      sessions.push({ input, key })
      const id = `cs_test_discount_${stamp}_${sessions.length}_${randomUUID().slice(0, 4)}`
      return { id, url: `https://checkout.stripe.com/c/pay/${id}`, expiresAt: input.expiresAt }
    },
    async expireCheckoutSession(id) {
      expired.push(id)
    },
  }
  return { gateway, sessions, expired }
}

async function code(data: Partial<DiscountCode> = {}): Promise<DiscountCode> {
  const created = await payload.create({
    collection: 'discount-codes',
    data: {
      code: `T${stamp}${codes.length}`,
      percent: 10,
      usage: 'unlimited',
      startsAt: day(-1),
      endsAt: day(1),
      ...data,
    } as DiscountCode,
    ...asAdmin(),
  })
  codes.push(created.id)
  return created
}

/** A write the server refuses: its message and field errors as one text. */
async function refusal(write: Promise<unknown>): Promise<string> {
  const error = await write.then(
    () => {
      throw new Error('Expected the write to be refused')
    },
    (reason: unknown) => reason,
  )
  const { message, data } = error as { message: string; data?: { errors?: { message: string }[] } }
  return [message, ...(data?.errors ?? []).map((entry) => entry.message)].join('\n')
}

const customerData = (label: string) => ({
  email: `discount-${label}-${stamp.toLowerCase()}@example.test`,
  password: `Discount password ${stamp}!`,
  firstName: 'Test',
  lastName: `Customer ${label}`,
  businessConfirmedAt: new Date().toISOString(),
  _verified: true,
})

const latestOrder = async (customer: Customer) => {
  const { docs } = await payload.find({
    collection: 'orders',
    where: { customer: { equals: customer.id } },
    sort: '-createdAt',
    limit: 1,
    depth: 0,
  })
  return docs[0] as Order | undefined
}

describe('discount rules', () => {
  it('takes the percentage off the net amount, up to the limit', () => {
    expect(discountAmount(55000, { percent: 10, maxAmount: null })).toBe(5500)
    // The owner's example: 50 % but at most 300 € on a 10,000 € app.
    expect(discountAmount(1_000_000, { percent: 50, maxAmount: 30000 })).toBe(30000)
    expect(discountAmount(40000, { percent: 50, maxAmount: 30000 })).toBe(20000)
    // Half a cent rounds up.
    expect(discountAmount(1005, { percent: 10, maxAmount: null })).toBe(101)
  })

  it('never computes more than 50 %', () => {
    expect(() => discountAmount(10000, { percent: 80, maxAmount: null })).toThrow(RangeError)
    expect(() => discountAmount(10000, { percent: 51, maxAmount: null })).toThrow(RangeError)
    expect(() => discountAmount(10000, { percent: 0, maxAmount: null })).toThrow(RangeError)
    expect(() => discountAmount(10000, { percent: 12.5, maxAmount: null })).toThrow(RangeError)
  })

  it('reads codes in any case and refuses anything else', () => {
    expect(normalizeDiscountCode('  sommer10 ')).toBe('SOMMER10')
    expect(normalizeDiscountCode('a')).toBeNull()
    expect(normalizeDiscountCode('SOMMER 10')).toBeNull()
    expect(normalizeDiscountCode(42)).toBeNull()
  })

  it('runs from the first to the last day, Berlin time', () => {
    const window = { startsAt: '2026-12-01T12:00:00.000Z', endsAt: '2026-12-31T12:00:00.000Z' }
    // 23:30 UTC on 30 November is already 1 December in Berlin.
    expect(discountWindow(window, new Date('2026-11-30T22:59:00Z'))).toBe('notStarted')
    expect(discountWindow(window, new Date('2026-11-30T23:30:00Z'))).toBe('running')
    expect(discountWindow(window, new Date('2026-12-31T22:30:00Z'))).toBe('running')
    expect(discountWindow(window, new Date('2026-12-31T23:30:00Z'))).toBe('ended')
    expect(berlinDay('2026-12-31T23:30:00Z')).toBe('2027-01-01')
  })

  const config: OrderingConfig = {
    mode: 'order',
    baseName: 'Custom app',
    basePrice: 1_000_000,
    baseDays: 30,
    depositPercent: null,
    questions: [],
    extras: [
      { id: 'api', title: 'API', price: 35000, days: 5, active: true, maintenanceSurcharge: 0 },
    ],
    maintenance: { basic: 5000, plus: null, plusHours: null },
  }
  const names = {
    orderNumber: 'R-2026-0001',
    serviceTitle: 'App',
    vatLabel: 'VAT 19%',
    depositLabel: 'Deposit',
    balanceLabel: 'Remaining balance',
    discountLabel: 'Discount code',
  }

  it('prices an order with a capped discount before VAT', () => {
    const quote = quoteOrder(config, [], 19, {}, { code: 'APP50', percent: 50, maxAmount: 30000 })
    expect(quote.subtotal).toBe(1_000_000)
    expect(quote.discount).toEqual({ code: 'APP50', percent: 50, maxAmount: 30000, amount: 30000 })
    expect(quote.vat).toBe(184300)
    expect(quote.total).toBe(970000 + 184300)
    const charge = chargeFor(quote, 'full', names)
    // Lines at list price, VAT on the discounted amount, the discount as a coupon.
    expect(charge.lines).toEqual([
      { name: 'Custom app', amount: 1_000_000 },
      { name: 'VAT 19%', amount: 184300 },
    ])
    expect(charge.discount).toEqual({ name: 'Discount code APP50', amount: 30000 })
    expect(charge.total).toBe(quote.total)
  })

  it('takes the deposit from the discounted amount', () => {
    const quote = quoteOrder(
      { ...config, depositPercent: 30 },
      [],
      19,
      {},
      {
        code: 'APP50',
        percent: 50,
        maxAmount: 30000,
      },
    )
    expect(quote.depositNet).toBe(291000)
    expect(quote.total).toBe(1154300)
    const charge = chargeFor(quote, 'deposit', names)
    expect(charge.discount).toBeNull()
    expect(charge.total).toBe(291000 + 55290)
  })

  it('discounts a bill the same way', () => {
    const totals = billTotals([{ title: 'App', pricing: 'fixed', amount: 1_000_000 }], 19, {
      code: 'APP50',
      percent: 50,
      maxAmount: 30000,
    })
    expect(totals).toMatchObject({ subtotal: 1_000_000, vat: 184300, total: 1154300 })
    expect(totals.discount?.amount).toBe(30000)
  })
})

describe('discount codes', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    previousSettings = await payload.findGlobal({ slug: 'shop-settings' })
    customerA = await payload.create({ collection: 'customers', data: customerData('a') })
    customerB = await payload.create({ collection: 'customers', data: customerData('b') })
    admin = await payload.create({
      collection: 'users',
      data: {
        email: `discount-admin-${stamp.toLowerCase()}@example.test`,
        password: `Discount admin ${stamp}!`,
        firstName: 'Shop',
        lastName: 'Admin',
      },
    })
    const service = (slug: string, basePrice: number, depositPercent?: number) =>
      payload.create({
        collection: 'services',
        data: {
          slug: `${slug}-${stamp.toLowerCase()}`,
          sortOrder: 950,
          title: slug,
          summary: 'Discount test service.',
          ordering: {
            mode: 'order',
            baseName: 'Package',
            basePrice,
            baseDays: 7,
            depositPercent,
            extras: [{ title: 'CMS', price: 35000, days: 5 }],
            maintenancePrice: 5000,
          },
          _status: 'published',
        },
      })
    website = await service('discount-website', 20000)
    app = await service('discount-app', 1_000_000, 30)
  })

  beforeEach(async () => {
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: { orderingEnabled: true, vatRate: '19' },
    })
  })

  afterAll(async () => {
    const customers = [customerA.id, customerB.id]
    await payload.delete({ collection: 'orders', where: { customer: { in: customers } } })
    if (bills.length)
      await payload.delete({ collection: 'bills', where: { id: { in: bills } }, ...system })
    if (codes.length)
      await payload.delete({
        collection: 'discount-codes',
        where: { id: { in: codes } },
        ...system,
      })
    await payload.delete({ collection: 'customers', where: { id: { in: customers } } })
    await payload.delete({ collection: 'services', where: { id: { in: [website.id, app.id] } } })
    await payload.delete({ collection: 'users', id: admin.id })
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: {
        orderingEnabled: previousSettings.orderingEnabled,
        vatRate: previousSettings.vatRate,
      },
    })
  })

  describe('admin and access', () => {
    it('lets the admin create codes, saved in capitals', async () => {
      const created = await code({
        code: `ok-${stamp.toLowerCase()}`,
        percent: 50,
        maxDiscount: 30000,
      })
      expect(created).toMatchObject({ code: `OK-${stamp}`, percent: 50, maxDiscount: 30000 })
    })

    it('refuses more than 50 %, even from the admin', async () => {
      for (const percent of [80, 51, 0, 12.5])
        expect(await refusal(code({ code: `BAD${stamp}${percent * 10}`, percent }))).toMatch(
          /1 to 50/,
        )
      const existing = await code()
      expect(
        await refusal(
          payload.update({
            collection: 'discount-codes',
            id: existing.id,
            data: { percent: 80 },
            ...asAdmin(),
          }),
        ),
      ).toMatch(/1 to 50/)
      // Also without access control (a server script).
      expect(
        await refusal(
          payload.update({
            collection: 'discount-codes',
            id: existing.id,
            data: { percent: 80 },
            ...system,
          }),
        ),
      ).toMatch(/1 to 50/)
    })

    it('refuses more than 50 % in the database itself', async () => {
      const existing = await code()
      await expect(
        payload.db.drizzle.execute(
          sql`UPDATE discount_codes SET percent = 80 WHERE id = ${existing.id}`,
        ),
      ).rejects.toThrow()
      await expect(
        payload.db.drizzle.execute(
          sql`UPDATE discount_codes SET max_discount = -5 WHERE id = ${existing.id}`,
        ),
      ).rejects.toThrow()
    })

    it('refuses an end date before the start date', async () => {
      expect(await refusal(code({ startsAt: day(2), endsAt: day(1) }))).toMatch(/on or after/)
    })

    it('keeps codes from customers and visitors', async () => {
      const existing = await code()
      for (const options of [asCustomer(customerA), { overrideAccess: false }]) {
        await expect(payload.find({ collection: 'discount-codes', ...options })).rejects.toThrow()
        await expect(
          payload.findByID({ collection: 'discount-codes', id: existing.id, ...options }),
        ).rejects.toThrow()
        await expect(
          payload.create({
            collection: 'discount-codes',
            data: {
              code: `HACK${stamp}`,
              percent: 50,
              usage: 'unlimited',
              startsAt: day(-1),
              endsAt: day(1),
            },
            ...options,
          }),
        ).rejects.toThrow()
        await expect(
          payload.update({
            collection: 'discount-codes',
            id: existing.id,
            data: { percent: 50 },
            ...options,
          }),
        ).rejects.toThrow()
      }
      // The admin can read it.
      const read = await payload.findByID({
        collection: 'discount-codes',
        id: existing.id,
        ...asAdmin(),
      })
      expect(read.code).toBe(existing.code)
    })
  })

  describe('order checkout', () => {
    const start = (
      stripe: StripeGateway,
      customer: Customer,
      discountCode: string | undefined,
      service = website,
      extraIds = [service.ordering!.extras![0].id!],
    ) =>
      createCheckout(
        { payload, stripe },
        {
          customer,
          locale: 'en',
          origin,
          kind: 'new',
          slug: service.slug,
          extraIds,
          termsAccepted: true,
          discountCode,
        },
      )

    it('applies a code: the order keeps it and Stripe charges the discounted total', async () => {
      const discount = await code({ percent: 10 })
      const { gateway, sessions } = fakeStripe()
      const result = await start(gateway, customerA, discount.code.toLowerCase())
      expect(result).toEqual({ url: expect.stringContaining('https://checkout.stripe.com/') })
      const order = await payload.findByID({
        collection: 'orders',
        id: sessions[0].input.reference.id,
        depth: 0,
      })
      // 200 € + 350 € CMS = 550 € net, 10 % off = 495 €, plus 19 % VAT.
      expect(order.snapshot).toMatchObject({
        subtotal: 55000,
        discount: { code: discount.code, percent: 10, maxAmount: null, amount: 5500 },
        vat: 9405,
        total: 58905,
      })
      expect(order.discountCode).toBe(discount.id)
      expect(sessions[0].input.lines).toEqual([
        { name: 'Package', amount: 20000 },
        { name: 'CMS', amount: 35000 },
        { name: expect.stringContaining('VAT'), amount: 9405 },
      ])
      expect(sessions[0].input.discount).toEqual({
        name: `Discount code ${discount.code}`,
        amount: 5500,
      })
      expect(order.payments?.[0]).toMatchObject({ kind: 'full', amount: 58905 })
      expect(order.balanceDue).toBe(58905)
    })

    it('caps the discount and takes the deposit from the discounted total', async () => {
      const discount = await code({ percent: 50, maxDiscount: 30000 })
      const { gateway, sessions } = fakeStripe()
      await start(gateway, customerA, discount.code, app)
      const order = await payload.findByID({
        collection: 'orders',
        id: sessions[0].input.reference.id,
        depth: 0,
      })
      // 10,350 € net, 50 % but at most 300 € off.
      expect(order.snapshot.discount?.amount).toBe(30000)
      expect(order.snapshot).toMatchObject({ depositPercent: 30, depositNet: 301500 })
      expect(sessions[0].input.discount ?? null).toBeNull()
      expect(order.payments?.[0]).toMatchObject({ kind: 'deposit', amount: 301500 + 57285 })
    })

    it('refuses codes that are unknown, off, not started or ended', async () => {
      const { gateway, sessions } = fakeStripe()
      const off = await code({ active: false })
      const later = await code({ startsAt: day(3), endsAt: day(5) })
      const ended = await code({ startsAt: day(-5), endsAt: day(-2) })
      expect(await start(gateway, customerA, 'NOPE-NOPE')).toEqual({ error: 'discountInvalid' })
      expect(await start(gateway, customerA, off.code)).toEqual({ error: 'discountInvalid' })
      expect(await start(gateway, customerA, later.code)).toEqual({ error: 'discountNotStarted' })
      expect(await start(gateway, customerA, ended.code)).toEqual({ error: 'discountExpired' })
      expect(sessions).toHaveLength(0)
    })

    it('lets a single-use code be used by one order only', async () => {
      const single = await code({ usage: 'single' })
      const { gateway, sessions, expired } = fakeStripe()
      const open = await start(gateway, customerA, single.code)
      expect(open).toHaveProperty('url')
      const first = (await latestOrder(customerA))!

      // While A's payment page is open, nobody else gets the code.
      expect(await start(gateway, customerB, single.code)).toEqual({ error: 'discountUsed' })
      expect(await checkDiscountCode(payload, single.code, new Date())).toEqual({
        ok: false,
        problem: 'used',
      })

      // A comes back from Stripe and continues with the same offer: the same payment page.
      expect(await start(gateway, customerA, single.code)).toEqual(open)
      expect(expired).toEqual([])

      // A changes the selection and checks out again: the old page is closed first.
      expect(await start(gateway, customerA, single.code, website, [])).toHaveProperty('url')
      expect(expired).toEqual([first.payments![0].checkoutSessionId])
      expect(
        await checkDiscountCode(payload, single.code, new Date(), { customerId: customerA.id }),
      ).toMatchObject({ ok: true })

      // Both of A's pages expire unpaid: the code is free again.
      for (const session of sessions) {
        const order = await payload.findByID({
          collection: 'orders',
          id: session.input.reference.id,
          depth: 0,
        })
        await payload.update({
          collection: 'orders',
          id: order.id,
          data: {
            status: 'cancelled',
            payments: order.payments!.map((payment) => ({
              ...payment,
              status: 'expired' as const,
            })),
          },
          ...system,
        })
      }
      expect(await start(gateway, customerB, single.code)).toHaveProperty('url')

      // B pays: the code is used for good, also for B.
      const paid = (await latestOrder(customerB))!
      await payload.update({
        collection: 'orders',
        id: paid.id,
        data: {
          payments: paid.payments!.map((payment) => ({ ...payment, status: 'paid' as const })),
        },
        ...system,
      })
      expect(await start(gateway, customerA, single.code)).toEqual({ error: 'discountUsed' })
      expect(await start(gateway, customerB, single.code)).toEqual({ error: 'discountUsed' })
    })

    it('lets two checkouts never both take a single-use code', async () => {
      const single = await code({ usage: 'single' })
      const { gateway } = fakeStripe()
      const results = await Promise.all([
        start(gateway, customerA, single.code),
        start(gateway, customerB, single.code),
      ])
      expect(results.filter((result) => 'url' in result)).toHaveLength(1)
      expect(results.filter((result) => 'error' in result)).toEqual([{ error: 'discountUsed' }])
    })

    it('lets everyone use an unlimited code', async () => {
      const unlimited = await code({ usage: 'unlimited' })
      const { gateway } = fakeStripe()
      expect(await start(gateway, customerA, unlimited.code)).toHaveProperty('url')
      expect(await start(gateway, customerB, unlimited.code)).toHaveProperty('url')
      expect(await start(gateway, customerB, unlimited.code)).toHaveProperty('url')
    })

    it('keeps codes that orders used', async () => {
      const used = await code()
      const { gateway } = fakeStripe()
      await start(gateway, customerA, used.code)
      expect(
        await refusal(payload.delete({ collection: 'discount-codes', id: used.id, ...asAdmin() })),
      ).toMatch(/Switch off/)
    })
  })

  describe('bills', () => {
    async function draft(data: Partial<Bill> = {}) {
      const bill = await payload.create({
        collection: 'bills',
        data: {
          customer: customerA.id,
          status: 'draft',
          vatMode: 'shop',
          title: 'Custom app',
          lines: [{ title: 'App development', pricing: 'fixed', amount: 1_000_000 }],
          ...data,
        } as Bill,
        depth: 0,
        ...asAdmin(),
      })
      bills.push(bill.id)
      return bill
    }
    const send = (bill: Bill) =>
      payload.update({
        collection: 'bills',
        id: bill.id,
        data: { status: 'sent' },
        depth: 0,
        ...asAdmin(),
      })

    it('takes the code off a bill and freezes it when sent', async () => {
      const discount = await code({ percent: 50, maxDiscount: 30000 })
      const bill = await draft({ discountCode: discount.id })
      expect(bill).toMatchObject({
        subtotal: 1_000_000,
        discount: { code: discount.code, percent: 50, maxAmount: 30000, amount: 30000 },
        vat: 184300,
        total: 1154300,
      })
      const sent = await send(bill)
      expect(sent).toMatchObject({ status: 'sent', total: 1154300, balanceDue: 1154300 })

      // Changing the code afterwards changes nothing on the sent bill.
      await payload.update({
        collection: 'discount-codes',
        id: discount.id,
        data: { percent: 10, maxDiscount: null },
        ...asAdmin(),
      })
      const again = await payload.update({
        collection: 'bills',
        id: bill.id,
        data: { discountCode: null, title: 'Changed' },
        depth: 0,
        ...asAdmin(),
      })
      expect(again).toMatchObject({ title: 'Custom app', total: 1154300 })
      expect(again.discount?.amount).toBe(30000)

      // The customer sees the discount but not the code record.
      const seen = await payload.findByID({
        collection: 'bills',
        id: bill.id,
        depth: 0,
        ...asCustomer(customerA),
      })
      expect(seen.discount).toMatchObject({ code: discount.code, amount: 30000 })
      expect(seen.discountCode).toBeUndefined()
    })

    it('charges a discounted bill in Stripe with the code as a coupon', async () => {
      const discount = await code({ percent: 10 })
      const bill = await send(await draft({ discountCode: discount.id }))
      const { gateway, sessions } = fakeStripe()
      const result = await createBillCheckout(
        { payload, stripe: gateway },
        { customer: customerA, billId: bill.id, locale: 'de', origin, termsAccepted: true },
      )
      expect(result).toHaveProperty('url')
      expect(sessions[0].input.lines).toEqual([
        { name: 'App development', amount: 1_000_000 },
        { name: 'USt. 19 %', amount: 171000 },
      ])
      expect(sessions[0].input.discount).toEqual({
        name: `Rabattcode ${discount.code}`,
        amount: 100000,
      })
      const stored = await payload.findByID({ collection: 'bills', id: bill.id, depth: 0 })
      expect(stored.payments?.[0].amount).toBe(stored.balanceDue)
      expect(stored.balanceDue).toBe(900000 + 171000)
    })

    it('lets a single-use code go on one sent bill only', async () => {
      const single = await code({ usage: 'single' })
      const first = await draft({ discountCode: single.id })
      // A second draft may hold it until the first one is sent.
      const second = await draft({ discountCode: single.id })
      await send(first)
      expect(await refusal(send(second))).toMatch(/already used/)
      // And checkout refuses it too.
      const { gateway } = fakeStripe()
      expect(
        await createCheckout(
          { payload, stripe: gateway },
          {
            customer: customerB,
            locale: 'en',
            origin,
            kind: 'new',
            slug: website.slug,
            extraIds: [],
            termsAccepted: true,
            discountCode: single.code,
          },
        ),
      ).toEqual({ error: 'discountUsed' })
    })

    it('refuses codes that are off or ended, and sending before the start', async () => {
      const ended = await code({ startsAt: day(-5), endsAt: day(-2) })
      expect(await refusal(draft({ discountCode: ended.id }))).toMatch(/has ended/)
      const later = await code({ startsAt: day(3), endsAt: day(5) })
      const waiting = await draft({ discountCode: later.id })
      expect(waiting.discount?.amount).toBe(100000)
      expect(await refusal(send(waiting))).toMatch(/not valid yet/)
      const off = await code({ active: false })
      expect(await refusal(draft({ discountCode: off.id }))).toMatch(/switched off/)
    })
  })
})
