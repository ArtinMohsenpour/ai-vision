// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { createBillCheckout } from '@/lib/shop/bill-checkout'
import { sessionReference, type CheckoutSessionInput, type StripeGateway } from '@/lib/shop/stripe'
import config from '@/payload.config'
import type { Bill, Customer, ShopSetting } from '@/payload-types'

const lifecycleExpiry = vi.hoisted(() => vi.fn(async (_sessionId: string) => {}))

// Recording a bank transfer makes the bill's lifecycle hook expire open sessions for the old
// amount through the configured gateway; here it records them and nothing reaches Stripe. The
// checkout under test gets its own fake gateway (`fakeStripe`).
vi.mock('@/lib/shop/stripe', async () => {
  const actual = await vi.importActual<typeof import('@/lib/shop/stripe')>('@/lib/shop/stripe')
  const gateway: StripeGateway = {
    async ensureCustomer() {
      throw new Error('Not used by the bill lifecycle')
    },
    async createCheckoutSession() {
      throw new Error('Not used by the bill lifecycle')
    },
    expireCheckoutSession: lifecycleExpiry,
  }
  return { ...actual, stripeGateway: () => gateway }
})

type BillData = Omit<Bill, 'id' | 'createdAt' | 'updatedAt'>

let payload: Payload
let customer: Customer
let other: Customer
let previousSettings: ShopSetting
const stamp = randomUUID().slice(0, 8)
const origin = 'http://localhost:3000'
const now = new Date()
const nowSeconds = Math.floor(now.getTime() / 1000)
const system = { overrideAccess: true, context: { shopSystem: true } } as const

/** Intl uses no-break spaces; compare the visible text. */
const visible = (text: string) => text.replace(/[  ]/g, ' ')

function fakeStripe() {
  const sessions: { id: string; input: CheckoutSessionInput; key: string }[] = []
  const expired: string[] = []
  const gateway: StripeGateway = {
    async ensureCustomer({ customerId, existing }) {
      return existing ?? `cus_test_${customerId}`
    },
    async createCheckoutSession(input, key) {
      const id = `cs_test_bill_${stamp}_${randomUUID().slice(0, 8)}`
      sessions.push({ id, input, key })
      return { id, url: `https://checkout.stripe.com/c/pay/${id}`, expiresAt: input.expiresAt }
    },
    async expireCheckoutSession(sessionId) {
      expired.push(sessionId)
    },
  }
  return { gateway, sessions, expired }
}

const customerData = (label: string) => ({
  email: `bill-checkout-${label}-${stamp}@example.test`,
  password: `Bill checkout password ${stamp}!`,
  firstName: 'Test',
  lastName: `Customer ${label}`,
  businessConfirmedAt: new Date().toISOString(),
  // Business customers in another EU country need a VAT ID for reverse-charge bills.
  vatId: 'ATU12345678',
  _verified: true,
})

/** 3.5 h × 80 € and a fixed 10,01 €: 290,01 € net, 55,10 € VAT, 345,11 € total at 19 %. */
async function bill(data: Partial<BillData> = {}): Promise<Bill> {
  return payload.create({
    collection: 'bills',
    data: {
      customer: customer.id,
      status: 'sent',
      vatMode: 'shop',
      title: 'Website-Projekt',
      lines: [
        { title: 'Entwicklung', pricing: 'hourly', hours: 3.5, hourlyRate: 8000 },
        { title: 'Einrichtung', pricing: 'fixed', amount: 1001 },
      ],
      ...data,
    } as BillData,
    depth: 0,
  })
}

const stored = (id: number) => payload.findByID({ collection: 'bills', id, depth: 0 })

const bankTransfer = (id: number, amount: number) =>
  payload.update({
    collection: 'bills',
    id,
    data: { manualPayments: [{ amount, method: 'bank_transfer', date: now.toISOString() }] },
    depth: 0,
  })

type PayOptions = { owner?: Customer; termsAccepted?: boolean; at?: Date }
const pay = (stripe: StripeGateway | null, billId: number, options: PayOptions = {}) =>
  createBillCheckout(
    { payload, stripe, now: () => options.at ?? now },
    {
      customer: options.owner ?? customer,
      billId,
      locale: 'en',
      origin,
      termsAccepted: options.termsAccepted ?? true,
    },
  )

describe('paying a bill', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    previousSettings = await payload.findGlobal({ slug: 'shop-settings' })
    customer = await payload.create({ collection: 'customers', data: customerData('a') })
    other = await payload.create({ collection: 'customers', data: customerData('b') })
  })

  beforeEach(async () => {
    await payload.updateGlobal({ slug: 'shop-settings', data: { vatRate: '19' } })
    lifecycleExpiry.mockClear()
  })

  afterAll(async () => {
    // Sent bills are kept for 8 years; only the system may remove these fixtures.
    await payload.delete({
      collection: 'bills',
      where: { customer: { in: [customer.id, other.id] } },
      ...system,
    })
    await payload.delete({
      collection: 'customers',
      where: { id: { in: [customer.id, other.id] } },
    })
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: { vatRate: previousSettings.vatRate },
    })
  })

  it('opens independent checkouts for two bills on one request and reuses concurrent attempts', async () => {
    const request = await payload.create({
      collection: 'quote-requests',
      data: {
        customer: customer.id,
        status: 'answered',
        projectStatus: 'quote_only',
        description: 'Two phases for the same project.',
      },
    })
    const first = await bill({ quoteRequest: request.id })
    const second = await bill({
      quoteRequest: request.id,
      lines: [{ title: 'Phase two', pricing: 'fixed', amount: 5000 }],
    })
    const stripe = fakeStripe()
    const [firstCheckout, repeated] = await Promise.all([
      pay(stripe.gateway, first.id),
      pay(stripe.gateway, first.id),
    ])
    expect(repeated).toEqual(firstCheckout)
    expect(stripe.sessions).toHaveLength(1)
    expect(await pay(stripe.gateway, second.id)).not.toEqual(firstCheckout)
    expect(stripe.sessions.map(({ input }) => input.reference)).toEqual([
      { type: 'bill', id: first.id },
      { type: 'bill', id: second.id },
    ])
    expect((await stored(first.id)).payments).toHaveLength(1)
    expect((await stored(second.id)).payments?.[0]?.amount).toBe(second.total)
  })

  it('opens a session with one line per bill line and a VAT line', async () => {
    const { gateway, sessions } = fakeStripe()
    const sent = await bill()
    const result = await pay(gateway, sent.id)

    expect(sessions).toHaveLength(1)
    const [{ id, input, key }] = sessions
    expect(result).toEqual({ url: `https://checkout.stripe.com/c/pay/${id}` })
    expect(input.lines.map((line) => ({ ...line, name: visible(line.name) }))).toEqual([
      { name: 'Entwicklung · 3.5 h × €80.00', amount: 28000 },
      { name: 'Einrichtung', amount: 1001 },
      { name: 'VAT 19%', amount: 5510 },
    ])
    expect(input.lines.reduce((sum, line) => sum + line.amount, 0)).toBe(sent.total)
    expect(input).toMatchObject({
      reference: { type: 'bill', id: sent.id },
      kind: 'bill',
      locale: 'en',
      stripeCustomerId: `cus_test_${customer.id}`,
      successUrl: `${origin}/en/account/payments/${sent.id}?checkout=return`,
      cancelUrl: `${origin}/en/account/payments/${sent.id}`,
      expiresAt: nowSeconds + 60 * 60,
    })
    expect(key).toBe(`bill-${sent.id}-0`)
    // What Stripe stores on the session and the payment intent; the webhook finds the bill by it.
    expect(sessionReference(input)).toEqual({
      clientReferenceId: `bill-${sent.id}`,
      metadata: { billId: String(sent.id), kind: 'bill' },
    })

    const saved = await stored(sent.id)
    expect(saved.payments).toHaveLength(1)
    expect(saved.payments?.[0]).toMatchObject({
      status: 'open',
      amount: 34511,
      refunded: 0,
      checkoutSessionId: id,
      checkoutUrl: `https://checkout.stripe.com/c/pay/${id}`,
      expiresAt: new Date((nowSeconds + 60 * 60) * 1000).toISOString(),
    })
    expect(saved).toMatchObject({
      status: 'sent',
      paymentStatus: 'unpaid',
      balanceDue: 34511,
      locale: 'en',
      termsAcceptedAt: now.toISOString(),
    })
    const owner = await payload.findByID({ collection: 'customers', id: customer.id })
    expect(owner.stripeCustomerId).toBe(`cus_test_${customer.id}`)
  })

  it('charges no VAT line for a reverse charge bill', async () => {
    const { gateway, sessions } = fakeStripe()
    const sent = await bill({ vatMode: 'reverse_charge' })
    await pay(gateway, sent.id)
    expect(sessions[0].input.lines.map((line) => line.amount)).toEqual([28000, 1001])
  })

  it('requires the terms', async () => {
    const { gateway, sessions } = fakeStripe()
    const sent = await bill()
    expect(await pay(gateway, sent.id, { termsAccepted: false })).toEqual({
      error: 'termsRequired',
    })
    expect(sessions).toHaveLength(0)
    const saved = await stored(sent.id)
    expect(saved.payments ?? []).toEqual([])
    expect(saved.termsAcceptedAt ?? null).toBeNull()
  })

  it("refuses another customer's bill", async () => {
    const { gateway, sessions } = fakeStripe()
    const theirs = await bill({ customer: other.id })
    expect(await pay(gateway, theirs.id)).toEqual({ error: 'notFound' })
    expect(await pay(gateway, 99_999_999)).toEqual({ error: 'notFound' })
    // The owner can pay it.
    expect(await pay(gateway, theirs.id, { owner: other })).toEqual({ url: expect.any(String) })
    expect(sessions).toHaveLength(1)
    expect((await stored(theirs.id)).payments).toHaveLength(1)
  })

  it('refuses draft, cancelled and paid bills', async () => {
    const { gateway, sessions } = fakeStripe()
    // The customer cannot see a draft at all.
    const draft = await bill({ status: 'draft' })
    expect(await pay(gateway, draft.id)).toEqual({ error: 'notFound' })

    const cancelled = await bill()
    await payload.update({ collection: 'bills', id: cancelled.id, data: { status: 'cancelled' } })
    expect(await pay(gateway, cancelled.id)).toEqual({ error: 'nothingDue' })

    const paidByTransfer = await bill()
    await bankTransfer(paidByTransfer.id, 34511)
    expect(await pay(gateway, paidByTransfer.id)).toEqual({ error: 'nothingDue' })

    const paidByStripe = await bill()
    await payload.update({
      collection: 'bills',
      id: paidByStripe.id,
      data: {
        payments: [{ status: 'paid', amount: 34511, checkoutSessionId: `cs_paid_${stamp}` }],
      },
      ...system,
    })
    expect(await pay(gateway, paidByStripe.id)).toEqual({ error: 'nothingDue' })

    // A payment Stripe is still confirming (for example a bank debit) blocks a second one.
    const pending = await bill()
    await payload.update({
      collection: 'bills',
      id: pending.id,
      data: {
        payments: [{ status: 'pending', amount: 34511, checkoutSessionId: `cs_pending_${stamp}` }],
      },
      ...system,
    })
    expect(await pay(gateway, pending.id)).toEqual({ error: 'nothingDue' })

    expect(sessions).toHaveLength(0)
  })

  it('refuses a balance below Stripe’s minimum of 0,50 €', async () => {
    const { gateway, sessions, expired } = fakeStripe()
    const almostPaid = await bill()
    expect((await bankTransfer(almostPaid.id, 34511 - 49)).balanceDue).toBe(49)
    expect(await pay(gateway, almostPaid.id)).toEqual({ error: 'nothingDue' })
    expect(sessions).toHaveLength(0)
    expect(expired).toHaveLength(0)
    expect((await stored(almostPaid.id)).payments ?? []).toEqual([])

    // 0,50 € can be paid.
    const smallest = await bill()
    await bankTransfer(smallest.id, 34511 - 50)
    expect(await pay(gateway, smallest.id)).toEqual({ url: expect.any(String) })
    expect(sessions[0].input.lines).toEqual([
      { name: `Remaining amount · ${smallest.number}`, amount: 50 },
    ])
  })

  it('reports Stripe as unavailable only after the bill checks', async () => {
    const sent = await bill()
    expect(await pay(null, sent.id)).toEqual({ error: 'unavailable' })
    expect(await pay(null, sent.id, { owner: other })).toEqual({ error: 'notFound' })
    expect((await stored(sent.id)).payments ?? []).toEqual([])
  })

  it('reuses the open session', async () => {
    const { gateway, sessions, expired } = fakeStripe()
    const sent = await bill()
    const first = await pay(gateway, sent.id)
    expect(await pay(gateway, sent.id)).toEqual(first)
    expect(sessions).toHaveLength(1)
    expect((await stored(sent.id)).payments).toHaveLength(1)

    // Once its hour is over Stripe has closed it: a new session with a new key.
    const later = new Date(now.getTime() + 2 * 60 * 60 * 1000)
    const next = await pay(gateway, sent.id, { at: later })
    expect(next).not.toEqual(first)
    expect(sessions).toHaveLength(2)
    expect(sessions[1].key).toBe(`bill-${sent.id}-1`)
    expect(expired).toEqual([])
  })

  it('expires the open session when the balance changed', async () => {
    const { gateway, sessions, expired } = fakeStripe()
    const sent = await bill()
    const first = await pay(gateway, sent.id)
    await bankTransfer(sent.id, 10000)
    // Saving the transfer already asks Stripe to close the page for the old amount.
    expect(lifecycleExpiry).toHaveBeenCalledWith(sessions[0].id)

    const second = await pay(gateway, sent.id)
    expect(second).not.toEqual(first)
    expect(expired).toEqual([sessions[0].id])
    expect(sessions).toHaveLength(2)
    expect(sessions[1].key).toBe(`bill-${sent.id}-1`)
    expect(sessions[1].input.lines).toEqual([
      { name: `Remaining amount · ${sent.number}`, amount: 24511 },
    ])
    const saved = await stored(sent.id)
    expect(
      saved.payments?.map(({ status, amount, checkoutSessionId }) => ({
        status,
        amount,
        checkoutSessionId,
      })),
    ).toEqual([
      { status: 'expired', amount: 34511, checkoutSessionId: sessions[0].id },
      { status: 'open', amount: 24511, checkoutSessionId: sessions[1].id },
    ])
    expect(saved.balanceDue).toBe(24511)

    // The new session is reused while the balance stays the same.
    expect(await pay(gateway, sent.id)).toEqual(second)
    expect(sessions).toHaveLength(2)
  })

  it('opens no new session while the old one cannot be expired', async () => {
    const { gateway, sessions } = fakeStripe()
    const sent = await bill()
    await pay(gateway, sent.id)
    await bankTransfer(sent.id, 10000)

    const failing: StripeGateway = {
      ...gateway,
      async expireCheckoutSession() {
        throw new Error('Stripe is down')
      },
    }
    await expect(pay(failing, sent.id)).rejects.toThrow('Stripe is down')
    expect(sessions).toHaveLength(1)
    const saved = await stored(sent.id)
    expect(saved.payments?.map((payment) => payment.status)).toEqual(['open'])
  })

  it('keeps the order session reference the webhook reads', () => {
    // Byte for byte as before bills existed: key order included.
    expect(
      JSON.stringify(sessionReference({ reference: { type: 'order', id: 42 }, kind: 'deposit' })),
    ).toBe(
      JSON.stringify({ clientReferenceId: '42', metadata: { orderId: '42', kind: 'deposit' } }),
    )
  })
})
