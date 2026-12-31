// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import type { Customer, Order, ShopSetting } from '@/payload-types'
import { stripeWebhook } from '../helpers/stripe-events'

let payload: Payload
let customer: Customer
let previousSettings: ShopSetting
const stamp = randomUUID().slice(0, 8)
const ownerEmail = `owner-${stamp}@example.test`
const { nextId, setUp, tearDown, mails, refundEvent, deliver, ...webhook } = stripeWebhook(stamp)

type SnapshotAnswers = NonNullable<Order['snapshot']['answers']>

async function createOrder(
  kind: 'full' | 'deposit',
  total = 65450,
  amount = total,
  answers: SnapshotAnswers = [],
) {
  const sessionId = nextId('cs_test')
  const order: Order = await payload.create({
    collection: 'orders',
    data: {
      customer: customer.id,
      locale: 'en',
      status: 'awaiting_payment',
      snapshot: {
        serviceTitle: 'Website',
        baseName: 'Simple website',
        basePrice: 20000,
        extras: [{ extraId: 'cms', title: 'CMS', price: 35000, days: 5 }],
        subtotal: 55000,
        vatRate: 19,
        vat: 10450,
        total,
        depositPercent: kind === 'deposit' ? 30 : 0,
        depositNet: kind === 'deposit' ? 16500 : 0,
        deliveryDays: 12,
        answers,
      },
      payments: [{ kind, status: 'open', amount, refunded: 0, checkoutSessionId: sessionId }],
    },
    overrideAccess: true,
    context: { shopSystem: true },
  })
  return { order, sessionId }
}

const sessionEvent = (
  type: string,
  order: Order,
  sessionId: string,
  overrides: Record<string, unknown> = {},
) =>
  webhook.sessionEvent(
    type,
    { metadata: { orderId: String(order.id) }, payments: order.payments },
    sessionId,
    overrides,
  )

const reload = (id: number) => payload.findByID({ collection: 'orders', id, depth: 0 })

describe('Stripe webhook', () => {
  beforeAll(async () => {
    await setUp()
    payload = await getPayload({ config: await config })
    previousSettings = await payload.findGlobal({ slug: 'shop-settings' })
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: { orderNotificationEmail: ownerEmail },
    })
    customer = await payload.create({
      collection: 'customers',
      data: {
        email: `shop-webhook-${stamp}@example.test`,
        password: `Shop webhook password ${stamp}!`,
        firstName: 'Ada',
        lastName: 'Muster',
        businessConfirmedAt: new Date().toISOString(),
        _verified: true,
      },
    })
  })

  afterAll(async () => {
    await payload.delete({ collection: 'orders', where: { customer: { equals: customer.id } } })
    await payload.delete({ collection: 'customers', id: customer.id })
    await payload.delete({ collection: 'stripe-events', where: { eventId: { like: stamp } } })
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: { orderNotificationEmail: previousSettings.orderNotificationEmail ?? null },
    })
    await tearDown()
  })

  it('rejects a bad signature with 400 and changes nothing', async () => {
    const { order, sessionId } = await createOrder('full')
    const response = await deliver(
      sessionEvent('checkout.session.completed', order, sessionId),
      't=1,v1=not-a-signature',
    )
    expect(response.status).toBe(400)
    expect((await reload(order.id)).paymentStatus).toBe('unpaid')
  })

  it('rejects live-mode events', async () => {
    const { order, sessionId } = await createOrder('full')
    const event = {
      ...sessionEvent('checkout.session.completed', order, sessionId),
      livemode: true,
    }
    expect((await deliver(event)).status).toBe(400)
    expect((await reload(order.id)).paymentStatus).toBe('unpaid')
  })

  it('marks a paid order, copies billing details and sends both emails', async () => {
    const { order, sessionId } = await createOrder('full')
    const response = await deliver(sessionEvent('checkout.session.completed', order, sessionId))
    expect(response.status).toBe(200)
    const paid = await reload(order.id)
    expect(paid).toMatchObject({
      paymentStatus: 'paid',
      status: 'new',
      amountPaid: 65450,
      balanceDue: 0,
    })
    expect(paid.payments?.[0]).toMatchObject({ status: 'paid', paymentIntentId: `pi_${sessionId}` })
    expect(paid.billing).toMatchObject({
      name: 'Ada Muster',
      company: 'Muster GmbH',
      city: 'Köln',
      vatId: 'DE123456789',
    })
    const customerMails = (await mails(customer.email)).filter((mail) =>
      mail.subject.includes(paid.number!),
    )
    expect(customerMails).toHaveLength(1)
    expect(customerMails[0].subject).toContain('Payment received')
    expect(customerMails[0].html).toContain(`/en/account/orders/${order.id}`)
    expect((await mails(ownerEmail)).some((mail) => mail.subject.includes(paid.number!))).toBe(true)
  })

  it('lists the order answers in both payment emails', async () => {
    const { order, sessionId } = await createOrder('full', 172550, 172550, [
      {
        questionId: 'design',
        question: 'Design',
        answerId: 'custom',
        answer: 'Custom design',
        price: 90000,
        days: 5,
      },
      {
        questionId: 'hosting',
        question: 'Domain and hosting',
        answerId: 'yearly',
        answer: 'Set it up for me, pay hosting yearly',
        price: 0,
        days: 0,
        recurringPrice: 15000,
        recurringInterval: 'year',
      },
    ])
    await deliver(sessionEvent('checkout.session.completed', order, sessionId))
    const paid = await reload(order.id)
    const [mail] = (await mails(customer.email)).filter((entry) =>
      entry.subject.includes(paid.number!),
    )
    // The one-off answer is an order line; the hosting is billed after launch.
    expect(mail.html).toContain('<li>+ Custom design: €900</li>')
    expect(mail.html).toContain('Design: Custom design')
    expect(mail.html).toContain(
      'Domain and hosting: Set it up for me, pay hosting yearly, €150 / year',
    )
    expect(mail.text).toContain('€150 / year')
    const [owner] = (await mails(ownerEmail)).filter((entry) =>
      entry.subject.includes(paid.number!),
    )
    expect(owner.html).toContain('Domain and hosting: Set it up for me, pay hosting yearly, €150 / year')
  })

  it('processes the same event once, even when delivered twice at the same time', async () => {
    const { order, sessionId } = await createOrder('full')
    const event = sessionEvent('checkout.session.completed', order, sessionId)
    const responses = await Promise.all([deliver(event), deliver(event)])
    expect(responses.map((response) => response.status)).toEqual([200, 200])
    const paid = await reload(order.id)
    expect(paid.payments?.filter((payment) => payment.status === 'paid')).toHaveLength(1)
    expect(paid.amountPaid).toBe(65450)
    const { totalDocs } = await payload.count({
      collection: 'stripe-events',
      where: { eventId: { equals: event.id } },
    })
    expect(totalDocs).toBe(1)
    expect(
      (await mails(customer.email)).filter((mail) => mail.subject.includes(paid.number!)),
    ).toHaveLength(1)
  })

  it('records a deposit, sends the balance request once, then settles the balance', async () => {
    const { order, sessionId } = await createOrder('deposit', 65450, 19635)
    await deliver(sessionEvent('checkout.session.completed', order, sessionId))
    const deposit = await reload(order.id)
    expect(deposit).toMatchObject({ paymentStatus: 'deposit_paid', balanceDue: 65450 - 19635 })

    await payload.update({ collection: 'orders', id: order.id, data: { balanceRequested: true } })
    await payload.update({
      collection: 'orders',
      id: order.id,
      data: { adminNotes: 'Called the customer.' },
    })
    const requestMails = (await mails(customer.email)).filter((mail) =>
      mail.subject.includes('Remaining balance due'),
    )
    expect(requestMails.filter((mail) => mail.subject.includes(deposit.number!))).toHaveLength(1)

    const balanceSession = nextId('cs_test')
    await payload.update({
      collection: 'orders',
      id: order.id,
      data: {
        payments: [
          ...(deposit.payments ?? []),
          {
            kind: 'balance',
            status: 'open',
            amount: 45815,
            refunded: 0,
            checkoutSessionId: balanceSession,
          },
        ],
      },
      overrideAccess: true,
      context: { shopSystem: true },
    })
    await deliver(
      sessionEvent('checkout.session.completed', await reload(order.id), balanceSession),
    )
    expect(await reload(order.id)).toMatchObject({ paymentStatus: 'paid', balanceDue: 0 })
  })

  it('waits for a pending bank payment, then marks it paid', async () => {
    const { order, sessionId } = await createOrder('full')
    await deliver(
      sessionEvent('checkout.session.completed', order, sessionId, { payment_status: 'unpaid' }),
    )
    const pending = await reload(order.id)
    expect(pending.payments?.[0].status).toBe('pending')
    expect(pending.paymentStatus).toBe('unpaid')
    await deliver(sessionEvent('checkout.session.async_payment_succeeded', order, sessionId))
    expect((await reload(order.id)).paymentStatus).toBe('paid')
  })

  it('cancels an unpaid order when its session expires', async () => {
    const { order, sessionId } = await createOrder('full')
    await deliver(
      sessionEvent('checkout.session.expired', order, sessionId, { payment_status: 'unpaid' }),
    )
    const expired = await reload(order.id)
    expect(expired.payments?.[0].status).toBe('expired')
    expect(expired.status).toBe('cancelled')
  })

  it('marks a partial refund', async () => {
    const { order, sessionId } = await createOrder('full')
    await deliver(sessionEvent('checkout.session.completed', order, sessionId))
    const refund = refundEvent(`pi_${sessionId}`, 10000)
    expect((await deliver(refund)).status).toBe(200)
    expect(await reload(order.id)).toMatchObject({
      paymentStatus: 'partially_refunded',
      amountRefunded: 10000,
    })
  })

  it('keeps the higher refund when Stripe delivers two refunds in the wrong order', async () => {
    const { order, sessionId } = await createOrder('full')
    await deliver(sessionEvent('checkout.session.completed', order, sessionId))
    const older = refundEvent(`pi_${sessionId}`, 10000)
    await deliver(refundEvent(`pi_${sessionId}`, 25000))
    expect((await deliver(older)).status).toBe(200)
    expect((await reload(order.id)).amountRefunded).toBe(25000)
  })

  it('asks Stripe to send a refund again when it arrives before its payment', async () => {
    const { order, sessionId } = await createOrder('full')
    const refund = refundEvent(`pi_${sessionId}`, 10000, { orderId: String(order.id) })
    expect((await deliver(refund)).status).toBe(500)
    await deliver(sessionEvent('checkout.session.completed', order, sessionId))
    expect((await deliver(refund)).status).toBe(200)
    expect((await reload(order.id)).amountRefunded).toBe(10000)
  })

  it('answers 500 and records nothing when the database fails, so Stripe retries', async () => {
    const { order, sessionId } = await createOrder('full')
    const event = sessionEvent('checkout.session.completed', order, sessionId)
    const spy = vi
      .spyOn(payload, 'findByID')
      .mockRejectedValueOnce(new Error('database unavailable'))
    try {
      expect((await deliver(event)).status).toBe(500)
    } finally {
      spy.mockRestore()
    }
    const { totalDocs } = await payload.count({
      collection: 'stripe-events',
      where: { eventId: { equals: event.id } },
    })
    expect(totalDocs).toBe(0)
    expect((await reload(order.id)).paymentStatus).toBe('unpaid')
    // Stripe's retry then succeeds.
    expect((await deliver(event)).status).toBe(200)
    expect((await reload(order.id)).paymentStatus).toBe('paid')
  })

  it('ignores an event whose session does not belong to the order', async () => {
    const { order } = await createOrder('full')
    const response = await deliver(
      sessionEvent('checkout.session.completed', order, 'cs_test_someone_else'),
    )
    expect(response.status).toBe(200)
    expect((await reload(order.id)).paymentStatus).toBe('unpaid')
  })
})
