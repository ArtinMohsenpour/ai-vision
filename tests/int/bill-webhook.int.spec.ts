// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { StripeGateway } from '@/lib/shop/stripe'
import config from '@/payload.config'
import type { Bill, Customer, ShopSetting } from '@/payload-types'
import { stripeWebhook, type Mail } from '../helpers/stripe-events'

const expireCheckoutSession = vi.hoisted(() => vi.fn(async (_sessionId: string) => {}))

// Cancelling a bill expires its open sessions through the gateway; nothing reaches Stripe. The
// webhook route keeps the real signature check.
vi.mock('@/lib/shop/stripe', async () => {
  const actual = await vi.importActual<typeof import('@/lib/shop/stripe')>('@/lib/shop/stripe')
  const gateway: StripeGateway = {
    async ensureCustomer() {
      throw new Error('Not used by the webhook')
    },
    async createCheckoutSession() {
      throw new Error('Not used by the webhook')
    },
    expireCheckoutSession,
  }
  return { ...actual, stripeGateway: () => gateway }
})

type BillData = Omit<Bill, 'id' | 'createdAt' | 'updatedAt'>
type Payment = NonNullable<Bill['payments']>[number]

let payload: Payload
let customer: Customer
let previousSettings: ShopSetting
const stamp = randomUUID().slice(0, 8)
const ownerEmail = `bill-owner-${stamp}@example.test`
const system = { overrideAccess: true, context: { shopSystem: true } } as const
const { nextId, setUp, tearDown, mails, refundEvent, deliver, ...webhook } = stripeWebhook(stamp)

/** 3.5 h × 80 € and a fixed 10,01 €: 290,01 € net, 55,10 € VAT, 345,11 € total at 19 %. */
const TOTAL = 34511

/** Intl uses no-break spaces; compare the visible text. */
const visible = (text = '') => text.replace(/[  ]/g, ' ')

/** A sent bill with one Stripe session the customer opened for the whole total. */
async function openBill(data: Partial<BillData> = {}, payment: Partial<Payment> = {}) {
  const sessionId = nextId('cs_test')
  const bill = await payload.create({
    collection: 'bills',
    data: {
      customer: customer.id,
      status: 'sent',
      vatMode: 'shop',
      title: 'Website-Projekt',
      locale: 'en',
      lines: [
        { title: 'Entwicklung', pricing: 'hourly', hours: 3.5, hourlyRate: 8000 },
        { title: 'Einrichtung', pricing: 'fixed', amount: 1001 },
      ],
      payments: [
        { status: 'open', amount: TOTAL, refunded: 0, checkoutSessionId: sessionId, ...payment },
      ],
      ...data,
    } as BillData,
    depth: 0,
    ...system,
  })
  return { bill, sessionId }
}

const sessionEvent = (
  type: string,
  bill: Bill,
  sessionId: string,
  overrides: Record<string, unknown> = {},
) =>
  webhook.sessionEvent(
    type,
    { metadata: { billId: String(bill.id), kind: 'bill' }, payments: bill.payments },
    sessionId,
    overrides,
  )

const reload = (id: number) => payload.findByID({ collection: 'bills', id, depth: 0 })

const mailsAbout = async (to: string, number: string) =>
  (await mails(to)).filter((mail) => mail.subject.includes(number))

const linkPath = (mail: Mail) => new URL(mail.html.match(/href="([^"]+)"/)![1]).pathname

/** Warnings the test expects, kept out of the test output. */
const quietWarnings = () => vi.spyOn(payload.logger, 'warn').mockImplementation(() => undefined)
const warned = (spy: ReturnType<typeof quietWarnings>) => JSON.stringify(spy.mock.calls)

describe('Stripe webhook for bills', () => {
  beforeAll(async () => {
    await setUp()
    payload = await getPayload({ config: await config })
    previousSettings = await payload.findGlobal({ slug: 'shop-settings' })
    customer = await payload.create({
      collection: 'customers',
      data: {
        email: `bill-webhook-${stamp}@example.test`,
        password: `Bill webhook password ${stamp}!`,
        firstName: 'Ada',
        lastName: 'Muster',
        businessConfirmedAt: new Date().toISOString(),
        _verified: true,
      },
    })
  })

  beforeEach(async () => {
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: { vatRate: '19', orderNotificationEmail: ownerEmail },
    })
    expireCheckoutSession.mockClear()
  })

  afterAll(async () => {
    // Sent bills are kept for 8 years; only the system may remove these fixtures.
    await payload.delete({
      collection: 'bills',
      where: { customer: { equals: customer.id } },
      ...system,
    })
    await payload.delete({ collection: 'customers', id: customer.id })
    await payload.delete({ collection: 'stripe-events', where: { eventId: { like: stamp } } })
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: {
        vatRate: previousSettings.vatRate,
        orderNotificationEmail: previousSettings.orderNotificationEmail ?? null,
      },
    })
    await tearDown()
  })

  it('marks a bill paid, copies billing details and emails both', async () => {
    const { bill, sessionId } = await openBill()
    const response = await deliver(sessionEvent('checkout.session.completed', bill, sessionId))
    expect(response.status).toBe(200)

    const paid = await reload(bill.id)
    expect(paid).toMatchObject({
      status: 'sent',
      paymentStatus: 'paid',
      amountPaid: TOTAL,
      balanceDue: 0,
    })
    expect(paid.payments?.[0]).toMatchObject({
      status: 'paid',
      amount: TOTAL,
      paymentIntentId: `pi_${sessionId}`,
    })
    expect(paid.payments?.[0].paidAt).toBeTruthy()
    expect(paid.billing).toMatchObject({
      name: 'Ada Muster',
      company: 'Muster GmbH',
      city: 'Köln',
      vatId: 'DE123456789',
    })

    const customerMails = await mailsAbout(customer.email, paid.number!)
    expect(customerMails).toHaveLength(1)
    const [mail] = customerMails
    expect(mail.subject).toBe(`Rheino – Payment received (${paid.number})`)
    expect(linkPath(mail)).toBe(`/en/account/payments/${bill.id}`)
    expect(mail.html).toContain(`payment request ${paid.number}`)
    expect(mail.html).toContain('Website-Projekt')
    expect(visible(mail.html)).toContain('Entwicklung · 3.5 h × €80.00: €280')
    expect(visible(mail.html)).toContain('Einrichtung: €10.01')
    expect(visible(mail.text)).toContain('VAT 19%: €55.10')
    expect(visible(mail.text)).toContain('Total: €345.11')
    // The bill is a payment request, never an invoice.
    expect(`${mail.subject} ${mail.html} ${mail.text}`).not.toMatch(/invoice|rechnung/i)
    // Only a cancelled bill promises a refund.
    expect(`${mail.html} ${mail.text}`).not.toContain('cancelled')

    const ownerMails = await mailsAbout(ownerEmail, paid.number!)
    expect(ownerMails).toHaveLength(1)
    const [owner] = ownerMails
    expect(owner.subject).toBe(`Rheino – Payment received: ${paid.number}`)
    expect(linkPath(owner)).toBe(`/admin/collections/bills/${bill.id}`)
    expect(visible(owner.text)).toContain('Website-Projekt · paid €345.11')
  })

  it('writes the customer email in the language of the payment', async () => {
    const { bill, sessionId } = await openBill({ locale: 'de', invoiceNumber: 'RE-2026-0042' })
    await deliver(sessionEvent('checkout.session.completed', bill, sessionId))
    const paid = await reload(bill.id)

    const [mail] = await mailsAbout(customer.email, paid.number!)
    expect(mail.subject).toBe(`Rheino – Zahlung erhalten (${paid.number})`)
    expect(linkPath(mail)).toBe(`/account/payments/${bill.id}`)
    expect(mail.html).toContain(`Zahlungsanforderung ${paid.number}`)
    expect(visible(mail.html)).toContain('Entwicklung · 3,5 h × 80,00 €: 280 €')
    expect(visible(mail.text)).toContain('USt. 19 %: 55,10 €')
    expect(visible(mail.text)).toContain('Gesamt: 345,11 €')
    // Only the number of the real invoice from the invoicing tool is called "Rechnung".
    expect(mail.html).toContain('Rechnung Nr. RE-2026-0042')
    expect(mail.html.match(/rechnung/gi)).toHaveLength(1)

    // The owner always reads English.
    const [owner] = await mailsAbout(ownerEmail, paid.number!)
    expect(owner.subject).toBe(`Rheino – Payment received: ${paid.number}`)
  })

  it('processes the same event once, even when delivered twice at the same time', async () => {
    const { bill, sessionId } = await openBill()
    const event = sessionEvent('checkout.session.completed', bill, sessionId)
    const responses = await Promise.all([deliver(event), deliver(event)])
    expect(responses.map((response) => response.status)).toEqual([200, 200])

    const paid = await reload(bill.id)
    expect(paid.payments?.filter((payment) => payment.status === 'paid')).toHaveLength(1)
    expect(paid.amountPaid).toBe(TOTAL)
    const { totalDocs } = await payload.count({
      collection: 'stripe-events',
      where: { eventId: { equals: event.id } },
    })
    expect(totalDocs).toBe(1)
    expect(await mailsAbout(customer.email, paid.number!)).toHaveLength(1)
  })

  it('ignores a session that is not on the bill', async () => {
    const { bill } = await openBill()
    const other = await openBill()
    const warnings = quietWarnings()
    try {
      // The metadata names a real bill, but the session was opened for another one.
      const foreign = sessionEvent('checkout.session.completed', bill, other.sessionId)
      expect((await deliver(foreign)).status).toBe(200)
      // A bill that does not exist.
      const unknown = webhook.sessionEvent(
        'checkout.session.completed',
        { metadata: { billId: '2000000000', kind: 'bill' } },
        nextId('cs_test'),
      )
      expect((await deliver(unknown)).status).toBe(200)
      expect(warnings).toHaveBeenCalledTimes(2)
    } finally {
      warnings.mockRestore()
    }
    for (const id of [bill.id, other.bill.id])
      expect(await reload(id)).toMatchObject({
        paymentStatus: 'unpaid',
        balanceDue: TOTAL,
        payments: [{ status: 'open' }],
      })
  })

  it('waits for a pending bank payment, then marks it paid', async () => {
    const { bill, sessionId } = await openBill()
    await deliver(
      sessionEvent('checkout.session.completed', bill, sessionId, { payment_status: 'unpaid' }),
    )
    const pending = await reload(bill.id)
    expect(pending.payments?.[0].status).toBe('pending')
    expect(pending).toMatchObject({ paymentStatus: 'unpaid', balanceDue: TOTAL })
    expect(await mailsAbout(customer.email, pending.number!)).toHaveLength(0)

    await deliver(sessionEvent('checkout.session.async_payment_succeeded', bill, sessionId))
    expect(await reload(bill.id)).toMatchObject({ paymentStatus: 'paid', balanceDue: 0 })
    expect(await mailsAbout(customer.email, pending.number!)).toHaveLength(1)
  })

  it('marks a failed bank payment failed and leaves the bill open', async () => {
    const { bill, sessionId } = await openBill({}, { status: 'pending' })
    await deliver(sessionEvent('checkout.session.async_payment_failed', bill, sessionId))
    expect(await reload(bill.id)).toMatchObject({
      status: 'sent',
      paymentStatus: 'unpaid',
      balanceDue: TOTAL,
      payments: [{ status: 'failed' }],
    })
  })

  it('marks an expired session expired and leaves the bill open', async () => {
    const { bill, sessionId } = await openBill()
    await deliver(
      sessionEvent('checkout.session.expired', bill, sessionId, { payment_status: 'unpaid' }),
    )
    expect(await reload(bill.id)).toMatchObject({
      status: 'sent',
      paymentStatus: 'unpaid',
      balanceDue: TOTAL,
      payments: [{ status: 'expired' }],
    })
  })

  it('marks a session paid that completed while the checkout was expiring it', async () => {
    // The checkout expires a session for an old amount; the customer may finish paying it just then.
    const { bill, sessionId } = await openBill({}, { status: 'expired' })
    await deliver(sessionEvent('checkout.session.completed', bill, sessionId))
    expect(await reload(bill.id)).toMatchObject({
      paymentStatus: 'paid',
      balanceDue: 0,
      payments: [{ status: 'paid', paymentIntentId: `pi_${sessionId}` }],
    })
  })

  it('records a partial refund on a bill', async () => {
    const { bill, sessionId } = await openBill()
    await deliver(sessionEvent('checkout.session.completed', bill, sessionId))
    expect((await deliver(refundEvent(`pi_${sessionId}`, 10000))).status).toBe(200)
    expect(await reload(bill.id)).toMatchObject({
      paymentStatus: 'partially_refunded',
      amountRefunded: 10000,
      payments: [{ status: 'paid', refunded: 10000 }],
    })

    await deliver(refundEvent(`pi_${sessionId}`, TOTAL))
    expect(await reload(bill.id)).toMatchObject({
      paymentStatus: 'refunded',
      amountRefunded: TOTAL,
    })
  })

  it('ignores a refund that matches no order and no bill', async () => {
    const warnings = quietWarnings()
    try {
      expect((await deliver(refundEvent(nextId('pi_test'), 500))).status).toBe(200)
      expect(warned(warnings)).toContain('charge.refunded')
    } finally {
      warnings.mockRestore()
    }
  })

  it('records a payment on a cancelled bill and logs a warning', async () => {
    const { bill, sessionId } = await openBill()
    // An older session whose `expired` event has not arrived yet: still open in the bill.
    const older = nextId('cs_test')
    await payload.update({
      collection: 'bills',
      id: bill.id,
      data: {
        payments: [
          { status: 'open', amount: TOTAL, refunded: 0, checkoutSessionId: older },
          ...(bill.payments ?? []),
        ],
      },
      ...system,
    })
    // The owner cancels while the customer is on the Stripe page, and the session stays open.
    await payload.update({ collection: 'bills', id: bill.id, data: { status: 'cancelled' } })
    await vi.waitFor(() => expect(expireCheckoutSession).toHaveBeenCalledTimes(2))
    expireCheckoutSession.mockClear()

    const warnings = quietWarnings()
    try {
      const response = await deliver(sessionEvent('checkout.session.completed', bill, sessionId))
      expect(response.status).toBe(200)
      // The money is real: recorded, and the owner refunds it in Stripe.
      const recorded = await reload(bill.id)
      expect(recorded).toMatchObject({
        status: 'cancelled',
        paymentStatus: 'paid',
        amountPaid: TOTAL,
        payments: [{ status: 'open' }, { status: 'paid' }],
      })
      expect(warned(warnings)).toContain(`${recorded.number} is cancelled`)
    } finally {
      warnings.mockRestore()
    }
    // A system write to a bill that was already cancelled does not expire its open sessions again.
    expect(expireCheckoutSession).not.toHaveBeenCalled()
    const [owner] = await mailsAbout(ownerEmail, bill.number!)
    expect(owner.text).toContain('This bill is cancelled. Refund the payment in Stripe.')
    // The customer is told the money comes back.
    const [mail] = await mailsAbout(customer.email, bill.number!)
    for (const body of [mail.html, mail.text])
      expect(body).toContain('This payment request was cancelled. We will refund your payment.')
  })

  it('tells a German customer about the refund on a cancelled bill', async () => {
    const { bill, sessionId } = await openBill({ locale: 'de' })
    await payload.update({ collection: 'bills', id: bill.id, data: { status: 'cancelled' } })
    const warnings = quietWarnings()
    try {
      await deliver(sessionEvent('checkout.session.completed', bill, sessionId))
    } finally {
      warnings.mockRestore()
    }
    const [mail] = await mailsAbout(customer.email, bill.number!)
    expect(mail.text).toContain(
      'Diese Zahlungsanforderung wurde storniert. Wir erstatten Ihnen Ihre Zahlung.',
    )
  })

  it('still emails the owner when the customer email fails', async () => {
    const { bill, sessionId } = await openBill()
    const send = payload.sendEmail.bind(payload)
    const failing = vi.spyOn(payload, 'sendEmail').mockImplementation(async (message) => {
      if ((message as { to?: unknown } | undefined)?.to === customer.email)
        throw new Error('The mail server refused the customer address')
      return send(message)
    })
    const errors = vi.spyOn(payload.logger, 'error').mockImplementation(() => undefined)
    const warnings = quietWarnings()
    try {
      const response = await deliver(sessionEvent('checkout.session.completed', bill, sessionId))
      expect(response.status).toBe(200)
      expect(await mailsAbout(customer.email, bill.number!)).toHaveLength(0)
      const owners = await mailsAbout(ownerEmail, bill.number!)
      expect(owners).toHaveLength(1)
      expect(owners[0].subject).toBe(`Rheino – Payment received: ${bill.number}`)
      // The failure is logged, naming the bill and keeping the error.
      const logged = errors.mock.calls.find(
        ([, message]) => typeof message === 'string' && message.includes(bill.number!),
      ) as [{ err: Error }, string] | undefined
      expect(logged?.[1]).toContain('to the customer')
      expect(logged?.[0].err.message).toBe('The mail server refused the customer address')
    } finally {
      failing.mockRestore()
      errors.mockRestore()
      warnings.mockRestore()
    }
    expect((await reload(bill.id)).paymentStatus).toBe('paid')
  })

  it('records a payment on an already paid bill and logs a warning', async () => {
    const { bill, sessionId } = await openBill()
    // Paid by bank transfer while the Stripe page was still open.
    await payload.update({
      collection: 'bills',
      id: bill.id,
      data: {
        manualPayments: [{ amount: TOTAL, method: 'bank_transfer', date: new Date().toISOString() }],
      },
    })
    const warnings = quietWarnings()
    try {
      await deliver(sessionEvent('checkout.session.completed', bill, sessionId))
      expect(await reload(bill.id)).toMatchObject({
        paymentStatus: 'paid',
        amountPaid: 2 * TOTAL,
        balanceDue: 0,
        payments: [{ status: 'paid' }],
      })
      expect(warned(warnings)).toContain(`${bill.number} was already paid`)
    } finally {
      warnings.mockRestore()
    }
    const [owner] = await mailsAbout(ownerEmail, bill.number!)
    expect(visible(owner.text)).toContain(
      'Paid €345.11 more than the total. Refund it in Stripe.',
    )
  })

  it('records the amount Stripe charged and warns when it differs', async () => {
    const { bill, sessionId } = await openBill()
    const warnings = quietWarnings()
    try {
      await deliver(
        sessionEvent('checkout.session.completed', bill, sessionId, { amount_total: TOTAL - 100 }),
      )
      expect(warned(warnings)).toContain(`different amount for bill ${bill.id}`)
    } finally {
      warnings.mockRestore()
    }
    expect(await reload(bill.id)).toMatchObject({
      paymentStatus: 'deposit_paid',
      amountPaid: TOTAL - 100,
      balanceDue: 100,
    })
  })

  it('answers 500 and records nothing when the database fails, so Stripe retries', async () => {
    const { bill, sessionId } = await openBill()
    const event = sessionEvent('checkout.session.completed', bill, sessionId)
    const lookup = vi
      .spyOn(payload, 'findByID')
      .mockRejectedValueOnce(new Error('database unavailable'))
    const errors = vi.spyOn(payload.logger, 'error').mockImplementation(() => undefined)
    try {
      expect((await deliver(event)).status).toBe(500)
    } finally {
      lookup.mockRestore()
      errors.mockRestore()
    }
    const { totalDocs } = await payload.count({
      collection: 'stripe-events',
      where: { eventId: { equals: event.id } },
    })
    expect(totalDocs).toBe(0)
    expect((await reload(bill.id)).paymentStatus).toBe('unpaid')
    // Stripe's retry then succeeds.
    expect((await deliver(event)).status).toBe(200)
    expect((await reload(bill.id)).paymentStatus).toBe('paid')
  })
})
