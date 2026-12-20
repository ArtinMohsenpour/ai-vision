// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { StripeGateway } from '@/lib/shop/stripe'
import config from '@/payload.config'
import type { Bill, Customer, QuoteRequest, ShopSetting, User } from '@/payload-types'

const expireCheckoutSession = vi.hoisted(() => vi.fn(async (_sessionId: string) => {}))

// Cancelling a bill expires its open Stripe sessions through the gateway; nothing reaches Stripe.
vi.mock('@/lib/shop/stripe', async () => {
  const actual = await vi.importActual<typeof import('@/lib/shop/stripe')>('@/lib/shop/stripe')
  const gateway: StripeGateway = {
    async ensureCustomer({ customerId, existing }) {
      return existing ?? `cus_test_${customerId}`
    },
    async createCheckoutSession() {
      throw new Error('Not used by the bill lifecycle')
    },
    expireCheckoutSession,
  }
  return { ...actual, stripeGateway: () => gateway }
})

type BillData = Omit<Bill, 'id' | 'createdAt' | 'updatedAt'>
type Line = Bill['lines'][number]

let payload: Payload
let admin: User
let customerA: Customer
let customerB: Customer
let previousSettings: ShopSetting
const stamp = randomUUID().slice(0, 8)
const bills: number[] = []
const requests: number[] = []

type WriteOptions = {
  user?: User & { collection: 'users' }
  overrideAccess: boolean
  context?: { shopSystem: true }
}
const system: WriteOptions = { overrideAccess: true, context: { shopSystem: true } }
const asAdmin = (): WriteOptions => ({
  user: { ...admin, collection: 'users' },
  overrideAccess: false,
})

const hourly = (hours: number, hourlyRate: number): Line => ({
  title: 'Entwicklung',
  pricing: 'hourly',
  hours,
  hourlyRate,
})
const fixed = (amount: number): Line => ({ title: 'Einrichtung', pricing: 'fixed', amount })
const today = () => new Date().toISOString()

const customerData = (label: string) => ({
  email: `bill-lifecycle-${label}-${stamp}@example.test`,
  password: `Bill lifecycle password ${stamp}!`,
  firstName: 'Test',
  lastName: `Customer ${label}`,
  businessConfirmedAt: new Date().toISOString(),
  // Business customers in another EU country need a VAT ID for reverse-charge bills.
  vatId: 'ATU12345678',
  _verified: true,
})

async function settings(data: Partial<ShopSetting>) {
  await payload.updateGlobal({ slug: 'shop-settings', data })
}

/** A draft written by the admin: 3.5 h × 80 € and a fixed 10,01 € unless said otherwise. */
async function draft(data: Partial<BillData> = {}): Promise<Bill> {
  const bill = await payload.create({
    collection: 'bills',
    data: {
      customer: customerA.id,
      status: 'draft',
      vatMode: 'shop',
      title: 'Website-Projekt',
      lines: [hourly(3.5, 8000), fixed(1001)],
      ...data,
    } as BillData,
    depth: 0,
    ...asAdmin(),
  })
  bills.push(bill.id)
  return bill
}

function update(bill: Pick<Bill, 'id'>, data: Partial<BillData>, options = asAdmin()) {
  return payload.update({ collection: 'bills', id: bill.id, data, depth: 0, ...options })
}

const send = (bill: Pick<Bill, 'id'>) => update(bill, { status: 'sent' })

const stored = (bill: Pick<Bill, 'id'>) =>
  payload.findByID({ collection: 'bills', id: bill.id, depth: 0 })

/** A write the hooks refuse: a 400 whose message or field errors are returned as one text. */
async function refusal(write: Promise<unknown>): Promise<string> {
  const error = await write.then(
    () => {
      throw new Error('Expected the write to be refused')
    },
    (reason: unknown) => reason,
  )
  const { message, status, data } = error as {
    message: string
    status?: number
    data?: { errors?: { message: string }[] }
  }
  expect(status, message).toBe(400)
  return [message, ...(data?.errors ?? []).map((entry) => entry.message)].join('\n')
}

async function createRequest(customer: Customer): Promise<QuoteRequest> {
  const request = await payload.create({
    collection: 'quote-requests',
    data: {
      customer: customer.id,
      status: 'answered',
      projectStatus: 'quote_only',
      serviceTitle: 'Website',
      serviceSlug: 'websites',
      locale: 'de',
      description: 'Wir brauchen eine neue Website für unser Café in Bonn.',
    },
    ...system,
  })
  requests.push(request.id)
  return request
}

describe('bill lifecycle', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    previousSettings = await payload.findGlobal({ slug: 'shop-settings' })
    customerA = await payload.create({ collection: 'customers', data: customerData('a') })
    customerB = await payload.create({ collection: 'customers', data: customerData('b') })
    admin = await payload.create({
      collection: 'users',
      data: {
        email: `bill-lifecycle-admin-${stamp}@example.test`,
        password: `Bill lifecycle admin ${stamp}!`,
        firstName: 'Shop',
        lastName: 'Admin',
      },
    })
  })

  beforeEach(async () => {
    await settings({ vatRate: '19' })
    expireCheckoutSession.mockClear()
  })

  afterAll(async () => {
    // Sent bills are kept for 8 years; only the system may remove these fixtures.
    if (bills.length)
      await payload.delete({ collection: 'bills', where: { id: { in: bills } }, ...system })
    if (requests.length)
      await payload.delete({ collection: 'quote-requests', where: { id: { in: requests } } })
    await payload.delete({
      collection: 'customers',
      where: { id: { in: [customerA.id, customerB.id] } },
    })
    await payload.delete({ collection: 'users', id: admin.id })
    await settings({ vatRate: previousSettings.vatRate })
  })

  it('computes line totals, VAT and total on a draft', async () => {
    // Totals from the browser are ignored.
    const bill = await draft({
      lines: [{ ...hourly(3.5, 8000), lineTotal: 1 }, fixed(1001)],
      subtotal: 1,
      vat: 1,
      total: 1,
      vatRate: 0,
    })
    expect(bill.lines.map((line) => line.lineTotal)).toEqual([28000, 1001])
    expect(bill).toMatchObject({
      status: 'draft',
      subtotal: 29001,
      vatRate: 19,
      vat: 5510,
      total: 34511,
      paymentStatus: 'unpaid',
      amountPaid: 0,
      balanceDue: 34511,
    })
    expect(bill.sentAt ?? null).toBeNull()

    const changed = await update(bill, { lines: [fixed(1000)] })
    expect(changed).toMatchObject({ subtotal: 1000, vat: 190, total: 1190, balanceDue: 1190 })
  })

  it('rounds VAT per line', async () => {
    const even = await draft({ lines: [fixed(1001), fixed(1001)] })
    expect(even).toMatchObject({ subtotal: 2002, vat: 380, total: 2382 })
    // 190,57 rounds up on each line (191 + 191); on the sum 381,14 would round down.
    const uneven = await draft({ lines: [fixed(1003), fixed(1003)] })
    expect(uneven).toMatchObject({ subtotal: 2006, vat: 382, total: 2388 })
  })

  it('leaves an invalid draft line to field validation', async () => {
    const message = await refusal(draft({ lines: [hourly(1.255, 8000)] }))
    expect(message).toMatch(/at most two decimals/)
  })

  it('reverse charge bills carry no VAT', async () => {
    const bill = await draft({ vatMode: 'reverse_charge' })
    expect(bill).toMatchObject({ vatRate: 0, vat: 0, subtotal: 29001, total: 29001 })
  })

  it('sending sets sentAt and freezes VAT', async () => {
    const before = Date.now()
    const sent = await send(await draft())
    expect(sent.status).toBe('sent')
    expect(new Date(sent.sentAt!).getTime()).toBeGreaterThanOrEqual(before - 1000)
    expect(sent).toMatchObject({ vatRate: 19, vat: 5510, total: 34511 })

    await settings({ vatRate: '0' })
    const later = await update(sent, { invoiceNumber: 'RE-2026-0001' })
    expect(later).toMatchObject({
      invoiceNumber: 'RE-2026-0001',
      vatRate: 19,
      vat: 5510,
      total: 34511,
      sentAt: sent.sentAt,
    })
  })

  it('refuses to send an empty or too small bill', async () => {
    // Created and sent in one step counts as sending a draft.
    const sentAtOnce = (lines: Line[]) =>
      payload.create({
        collection: 'bills',
        data: { customer: customerA.id, status: 'sent', vatMode: 'shop', title: 'Direkt', lines },
        ...asAdmin(),
      })
    expect(await refusal(sentAtOnce([]))).toMatch(/at least one line before it can be sent/)
    // 100.000 € net plus 19 % VAT; a draft that large is already refused by the totals' fields.
    expect(await refusal(sentAtOnce([fixed(10_000_000)]))).toMatch(
      /total between 0,50 € and 100\.000 €/,
    )

    const tooSmall = await draft({ vatMode: 'reverse_charge', lines: [fixed(49)] })
    expect(await refusal(send(tooSmall))).toMatch(/total between 0,50 € and 100\.000 €/)
    const unchanged = await stored(tooSmall)
    expect(unchanged.status).toBe('draft')
    expect(unchanged.sentAt ?? null).toBeNull()
    // The smallest total Stripe accepts can be sent.
    const smallest = await draft({ vatMode: 'reverse_charge', lines: [fixed(50)] })
    expect((await send(smallest)).status).toBe('sent')

    // A line made invalid while sending is refused with a clear message.
    const bill = await draft()
    expect(await refusal(update(bill, { status: 'sent', lines: [hourly(1.255, 8000)] }))).toMatch(
      /Line 1/,
    )
  })

  it('a sent bill keeps its lines and amounts', async () => {
    const request = await createRequest(customerA)
    const sent = await send(await draft({ quoteRequest: request.id }))
    const changes: Partial<BillData> = {
      title: 'Geändert',
      description: 'Neu',
      lines: [fixed(100)],
      customer: customerB.id,
      quoteRequest: null,
      vatMode: 'reverse_charge',
      total: 1,
      vatRate: 0,
    }
    const byAdmin = await update(sent, {
      ...changes,
      invoiceNumber: 'RE-2026-0002',
      adminNotes: 'Überweisung angekündigt',
    })
    // Trusted Local API writes (no access checks) are held by the hook too.
    const trusted = await update(sent, changes, { overrideAccess: true })
    for (const bill of [byAdmin, trusted]) {
      expect(bill).toMatchObject({
        title: 'Website-Projekt',
        customer: customerA.id,
        quoteRequest: request.id,
        vatMode: 'shop',
        subtotal: 29001,
        vatRate: 19,
        vat: 5510,
        total: 34511,
        invoiceNumber: 'RE-2026-0002',
        adminNotes: 'Überweisung angekündigt',
      })
      expect(bill.description ?? null).toBeNull()
      expect(bill.lines.map((line) => line.lineTotal)).toEqual([28000, 1001])
    }
  })

  it('refuses to send a reverse charge bill while the shop charges no VAT', async () => {
    await settings({ vatRate: '0' })
    // A reverse charge draft can be prepared, but not sent.
    const reverse = await draft({ vatMode: 'reverse_charge' })
    expect(await refusal(send(reverse))).toMatch(
      /Reverse charge only applies while you charge 19 % VAT/,
    )
    expect(await refusal(update(reverse, { status: 'sent' }, system))).toMatch(
      /Reverse charge only applies while you charge 19 % VAT/,
    )
    const unchanged = await stored(reverse)
    expect(unchanged.status).toBe('draft')
    expect(unchanged.sentAt ?? null).toBeNull()
    // A bill with the shop's VAT is sent at 0 % as usual.
    expect((await send(await draft())).status).toBe('sent')

    // At 19 % reverse charge is allowed.
    await settings({ vatRate: '19' })
    expect(await send(reverse)).toMatchObject({ status: 'sent', vatRate: 0, vat: 0 })
  })

  it('refuses sent → draft, draft → cancelled and leaving cancelled', async () => {
    const open = await draft()
    expect(await refusal(update(open, { status: 'cancelled' }))).toMatch(
      /Delete a draft instead of cancelling it/,
    )
    const sent = await send(await draft())
    expect(await refusal(update(sent, { status: 'draft' }))).toMatch(
      /Sent bills cannot go back to draft/,
    )
    const cancelled = await update(sent, { status: 'cancelled' })
    expect(cancelled.status).toBe('cancelled')
    for (const status of ['draft', 'sent'] as const)
      expect(await refusal(update(cancelled, { status }))).toMatch(
        /Cancelled bills cannot be changed/,
      )
    // The system (checkout, webhooks) follows the same rules.
    expect(await refusal(update(cancelled, { status: 'sent' }, system))).toMatch(
      /Cancelled bills cannot be changed/,
    )
    expect((await stored(cancelled)).status).toBe('cancelled')
  })

  it('cancels only while unpaid', async () => {
    const paid = await send(await draft())
    await update(
      paid,
      { payments: [{ status: 'paid', amount: 34511, checkoutSessionId: 'cs_test_paid' }] },
      system,
    )
    expect(await refusal(update(paid, { status: 'cancelled' }))).toMatch(
      /Only unpaid bills can be cancelled/,
    )

    const pending = await send(await draft())
    await update(
      pending,
      { payments: [{ status: 'pending', amount: 34511, checkoutSessionId: 'cs_test_pending' }] },
      system,
    )
    expect(await refusal(update(pending, { status: 'cancelled' }))).toMatch(
      /Only unpaid bills can be cancelled/,
    )

    const partly = await send(await draft())
    await update(partly, {
      manualPayments: [{ amount: 10000, method: 'bank_transfer', date: today() }],
    })
    expect(await refusal(update(partly, { status: 'cancelled' }))).toMatch(
      /Only unpaid bills can be cancelled/,
    )
    for (const bill of [paid, pending, partly]) expect((await stored(bill)).status).toBe('sent')

    const unpaid = await send(await draft())
    const before = Date.now()
    const cancelled = await update(unpaid, { status: 'cancelled' })
    expect(cancelled.status).toBe('cancelled')
    expect(new Date(cancelled.cancelledAt!).getTime()).toBeGreaterThanOrEqual(before - 1000)
    expect(cancelled.sentAt).toBe(unpaid.sentAt)
    expect(expireCheckoutSession).not.toHaveBeenCalled()
  })

  it('cancelling expires the open Stripe session', async () => {
    const sent = await send(await draft())
    await update(
      sent,
      {
        payments: [
          { status: 'expired', amount: 34511, checkoutSessionId: 'cs_test_old' },
          { status: 'open', amount: 34511, checkoutSessionId: 'cs_test_x' },
        ],
      },
      system,
    )
    await update(sent, { status: 'cancelled' })
    await vi.waitFor(() => expect(expireCheckoutSession).toHaveBeenCalledWith('cs_test_x'))
    expect(expireCheckoutSession).toHaveBeenCalledTimes(1)
  })

  it('a failed expiry is logged and the bill stays cancelled', async () => {
    const sent = await send(await draft())
    await update(
      sent,
      { payments: [{ status: 'open', amount: 34511, checkoutSessionId: 'cs_test_fails' }] },
      system,
    )
    expireCheckoutSession.mockRejectedValueOnce(new Error('Stripe is down'))
    const logged = vi.spyOn(payload.logger, 'error').mockImplementation(() => undefined)
    try {
      const cancelled = await update(sent, { status: 'cancelled' })
      expect(cancelled.status).toBe('cancelled')
      await vi.waitFor(() => expect(logged).toHaveBeenCalled())
      expect(JSON.stringify(logged.mock.calls)).toContain('cs_test_fails')
    } finally {
      logged.mockRestore()
    }
    expect((await stored(sent)).status).toBe('cancelled')
  })

  it('recording a bank transfer expires open Stripe pages for another amount', async () => {
    const sent = await send(await draft())
    await update(
      sent,
      {
        payments: [
          { status: 'expired', amount: 34511, checkoutSessionId: 'cs_test_balance_old' },
          { status: 'open', amount: 34511, checkoutSessionId: 'cs_test_balance_full' },
          { status: 'open', amount: 24511, checkoutSessionId: 'cs_test_balance_rest' },
        ],
      },
      system,
    )
    // An update that leaves the balance as it is does not touch Stripe.
    await update(sent, { invoiceNumber: 'RE-2026-0010', adminNotes: 'Überweisung kommt' })
    expect(expireCheckoutSession).not.toHaveBeenCalled()

    const partly = await update(sent, {
      manualPayments: [{ amount: 10000, method: 'bank_transfer', date: today() }],
    })
    expect(partly.balanceDue).toBe(24511)
    // Only the page for the old amount: the open one for the new balance can still be paid.
    await vi.waitFor(() =>
      expect(expireCheckoutSession).toHaveBeenCalledWith('cs_test_balance_full'),
    )
    expect(expireCheckoutSession).toHaveBeenCalledTimes(1)
    // The stored entries wait for Stripe's `checkout.session.expired` event.
    expect((await stored(sent)).payments?.map((payment) => payment.status)).toEqual([
      'expired',
      'open',
      'open',
    ])

    // Paid in full by bank transfer: no open page may take money any more.
    expireCheckoutSession.mockClear()
    const paid = await update(sent, {
      manualPayments: [
        { amount: 10000, method: 'bank_transfer', date: today() },
        { amount: 24511, method: 'bank_transfer', date: today() },
      ],
    })
    expect(paid).toMatchObject({ paymentStatus: 'paid', balanceDue: 0 })
    await vi.waitFor(() => expect(expireCheckoutSession).toHaveBeenCalledTimes(2))
    expect(expireCheckoutSession.mock.calls.map(([id]) => id).sort()).toEqual([
      'cs_test_balance_full',
      'cs_test_balance_rest',
    ])
  })

  it('a manual bank transfer settles the bill', async () => {
    const open = await draft()
    expect(
      await refusal(
        update(open, {
          manualPayments: [{ amount: 34511, method: 'bank_transfer', date: today() }],
        }),
      ),
    ).toMatch(/Record payments only on sent bills/)

    const sent = await send(open)
    const partly = await update(sent, {
      manualPayments: [{ amount: 10000, method: 'bank_transfer', date: today() }],
    })
    expect(partly).toMatchObject({
      paymentStatus: 'deposit_paid',
      amountPaid: 10000,
      balanceDue: 24511,
    })
    const paid = await update(sent, {
      manualPayments: [{ amount: 34511, method: 'bank_transfer', date: today() }],
    })
    expect(paid).toMatchObject({ paymentStatus: 'paid', amountPaid: 34511, balanceDue: 0 })
  })

  it('hides the note of a manual payment from the customer', async () => {
    const sent = await send(await draft())
    await update(sent, {
      manualPayments: [
        { amount: 10000, method: 'bank_transfer', date: today(), note: 'Sparkasse, Ref 42' },
      ],
    })
    const forCustomer = await payload.findByID({
      collection: 'bills',
      id: sent.id,
      user: { ...customerA, collection: 'customers' },
      overrideAccess: false,
    })
    expect(forCustomer.manualPayments).toHaveLength(1)
    expect(forCustomer.manualPayments?.[0].amount).toBe(10000)
    expect(forCustomer.manualPayments?.[0].note).toBeUndefined()
    const forAdmin = await payload.findByID({ collection: 'bills', id: sent.id, ...asAdmin() })
    expect(forAdmin.manualPayments?.[0].note).toBe('Sparkasse, Ref 42')
  })

  it("the request's customer fills an empty customer", async () => {
    const request = await createRequest(customerB)
    // As the admin form sends it from "+ New" in the request's bills: no customer at all.
    const created = await payload.create({
      collection: 'bills',
      data: {
        status: 'draft',
        vatMode: 'shop',
        title: 'Website-Projekt',
        lines: [fixed(20000)],
        quoteRequest: request.id,
      } as BillData,
      depth: 0,
      ...asAdmin(),
    })
    bills.push(created.id)
    expect(created.customer).toBe(customerB.id)
    expect((await stored(created)).customer).toBe(customerB.id)
    // An explicitly emptied field is filled the same way.
    const emptied = await draft({ customer: null as never, quoteRequest: request.id })
    expect(emptied.customer).toBe(customerB.id)
  })

  it('lets the admin form save a bill with only a quote request', async () => {
    // The validation the admin form runs before it submits (form state) and the server runs again.
    const customer = payload.collections.bills.config.flattenedFields.find(
      (field) => field.name === 'customer',
    )
    if (!customer || !('validate' in customer) || !customer.validate)
      throw new Error('The customer field has no validation')
    const validate = customer.validate as (
      value: unknown,
      options: unknown,
    ) => Promise<string | true> | string | true
    const options = (siblingData: Record<string, unknown>) => ({ siblingData, required: true })
    expect(await validate(null, options({ quoteRequest: 7 }))).toBe(true)
    expect(await validate(undefined, options({ quoteRequest: 7 }))).toBe(true)
    expect(await validate(null, options({ quoteRequest: null }))).toBe(
      'Choose a customer or a quote request.',
    )
  })

  it('never stores a bill without a customer', async () => {
    const withoutCustomer = (data: Partial<BillData>) =>
      payload.create({
        collection: 'bills',
        data: {
          status: 'draft',
          vatMode: 'shop',
          title: 'Ohne Kunde',
          lines: [fixed(20000)],
          ...data,
        } as BillData,
        ...asAdmin(),
      })
    expect(await refusal(withoutCustomer({}))).toMatch(/Choose a customer or a quote request/)
    expect(await refusal(withoutCustomer({ quoteRequest: 2_000_000_000 }))).toMatch(
      /The quote request was not found\. Choose a customer/,
    )
    // Also not by a trusted write that skips access checks.
    expect(
      await refusal(
        payload.create({
          collection: 'bills',
          data: {
            status: 'draft',
            vatMode: 'shop',
            title: 'Ohne Kunde',
            lines: [fixed(20000)],
          } as BillData,
          ...system,
        }),
      ),
    ).toMatch(/Choose a customer or a quote request/)
    const { totalDocs } = await payload.count({
      collection: 'bills',
      where: { title: { equals: 'Ohne Kunde' } },
    })
    expect(totalDocs).toBe(0)
  })

  it('refuses a request of another customer', async () => {
    const request = await createRequest(customerB)
    expect(await refusal(draft({ customer: customerA.id, quoteRequest: request.id }))).toMatch(
      /The quote request belongs to another customer/,
    )
  })

  it('deletes unused drafts, sent bills and cancelled bills, and keeps payment history', async () => {
    const open = await draft()
    const sent = await send(await draft())
    const cancelled = await update(await send(await draft()), { status: 'cancelled' })
    for (const bill of [open, sent, cancelled]) {
      await payload.delete({ collection: 'bills', id: bill.id, ...asAdmin() })
      await expect(stored(bill)).rejects.toThrow()
    }
    const used = await send(await draft())
    await update(
      used,
      { payments: [{ status: 'open', amount: used.total!, checkoutSessionId: 'test_history' }] },
      system,
    )
    expect(
      await refusal(payload.delete({ collection: 'bills', id: used.id, ...asAdmin() })),
    ).toMatch(/payment activity/)
    const paid = await send(await draft())
    await update(paid, {
      manualPayments: [{ amount: paid.total!, method: 'bank_transfer', date: today() }],
    })
    expect(
      await refusal(payload.delete({ collection: 'bills', id: paid.id, ...asAdmin() })),
    ).toMatch(/payment activity/)
  })

  it('keeps custom numbers and per-bill VAT choices through sending', async () => {
    const bill = await draft({ number: 'CUSTOM-' + stamp, vatMode: 'zero' })
    expect(bill).toMatchObject({ number: 'CUSTOM-' + stamp, vatRate: 0, total: 29001 })
    await settings({ vatRate: '0' })
    const edited = await update(bill, { number: 'PROJECT-' + stamp, vatMode: 'standard' })
    const sent = await send(edited)
    expect(sent).toMatchObject({ number: 'PROJECT-' + stamp, vatRate: 19, total: 34511 })
    expect(await update(sent, { number: 'Changed', vatMode: 'zero' })).toMatchObject({
      number: sent.number,
      vatRate: 19,
      total: 34511,
    })
  })

  describe('restoring a version', () => {
    const versions = async (bill: Pick<Bill, 'id'>) =>
      (
        await payload.findVersions({
          collection: 'bills',
          where: { parent: { equals: bill.id } },
          sort: 'createdAt',
          limit: 100,
          depth: 0,
          ...asAdmin(),
        })
      ).docs
    const restore = (versionId: number | string) =>
      payload.restoreVersion({ collection: 'bills', id: String(versionId), depth: 0, ...asAdmin() })

    it('refuses a draft-era version of a sent bill', async () => {
      const sent = await send(await draft())
      const draftEra = (await versions(sent)).filter((entry) => entry.version.status === 'draft')
      expect(draftEra.length).toBeGreaterThan(0)
      expect(await refusal(restore(draftEra.at(-1)!.id))).toMatch(
        /Sent bills cannot go back to draft/,
      )
      expect(await stored(sent)).toMatchObject({
        status: 'sent',
        sentAt: sent.sentAt,
        total: 34511,
      })
    })

    it('keeps the current lines and payments when restoring an earlier version', async () => {
      const sent = await send(await draft())
      // Sent, with no invoice number and no payment yet.
      const earlier = (await versions(sent)).at(-1)!
      expect(earlier.version).toMatchObject({ status: 'sent', payments: [] })
      await update(sent, { invoiceNumber: 'RE-2026-0020' })
      await update(
        sent,
        {
          payments: [
            {
              status: 'paid',
              amount: 34511,
              checkoutSessionId: 'cs_test_restore',
              paidAt: today(),
            },
          ],
        },
        system,
      )
      const current = await stored(sent)

      const restored = await restore(earlier.id)
      for (const bill of [restored, await stored(sent)]) {
        expect(bill).toMatchObject({
          status: 'sent',
          number: current.number,
          sentAt: current.sentAt,
          total: 34511,
          paymentStatus: 'paid',
          amountPaid: 34511,
          balanceDue: 0,
        })
        expect(bill.lines).toEqual(current.lines)
        expect(bill.payments).toEqual(current.payments)
        // Fields the admin may still edit come back from the version.
        expect(bill.invoiceNumber ?? null).toBeNull()
      }
    })

    it('keeps recorded bank transfers when restoring an earlier version', async () => {
      const sent = await send(await draft())
      // Sent, before any bank transfer was recorded.
      const earlier = (await versions(sent)).at(-1)!
      expect(earlier.version.manualPayments ?? []).toEqual([])
      await update(sent, {
        manualPayments: [{ amount: 34511, method: 'bank_transfer', date: today() }],
      })
      const current = await stored(sent)
      expect(current.paymentStatus).toBe('paid')

      const restored = await restore(earlier.id)
      for (const bill of [restored, await stored(sent)]) {
        expect(bill.manualPayments).toEqual(current.manualPayments)
        expect(bill).toMatchObject({ paymentStatus: 'paid', amountPaid: 34511, balanceDue: 0 })
      }
    })
  })

  describe('duplicating', () => {
    const duplicate = async (bill: Pick<Bill, 'id'>) => {
      const copy = await payload.duplicate({
        collection: 'bills',
        id: bill.id,
        depth: 0,
        ...asAdmin(),
      })
      bills.push(copy.id)
      return copy
    }
    const lineContent = (bill: Bill) =>
      bill.lines.map(({ title, description, pricing, hours, hourlyRate, amount, lineTotal }) => ({
        title,
        description,
        pricing,
        hours,
        hourlyRate,
        amount,
        lineTotal,
      }))

    it('a sent, paid bill becomes a fresh draft with the same content', async () => {
      const request = await createRequest(customerA)
      const sent = await send(
        await draft({
          quoteRequest: request.id,
          description: 'Wartung im März',
          adminNotes: 'Vorlage für April',
        }),
      )
      await update(sent, {
        invoiceNumber: 'RE-2026-0003',
        manualPayments: [
          { amount: 10000, method: 'bank_transfer', date: today(), note: 'Sparkasse' },
        ],
      })
      await update(
        sent,
        {
          payments: [
            { status: 'paid', amount: 24511, checkoutSessionId: 'cs_test_dup', paidAt: today() },
          ],
          billing: { name: 'Ada Muster', city: 'Bonn' },
          termsAcceptedAt: today(),
          locale: 'en',
        },
        system,
      )
      const source = await stored(sent)
      expect(source.paymentStatus).toBe('paid')

      // Totals of the copy follow today's shop settings, not the source's frozen VAT.
      await settings({ vatRate: '0' })
      const copy = await duplicate(source)
      expect(copy).toMatchObject({
        status: 'draft',
        paymentStatus: 'unpaid',
        amountPaid: 0,
        amountRefunded: 0,
        balanceDue: 29001,
        customer: customerA.id,
        quoteRequest: request.id,
        title: 'Website-Projekt',
        description: 'Wartung im März',
        vatMode: 'shop',
        adminNotes: 'Vorlage für April',
        subtotal: 29001,
        vatRate: 0,
        vat: 0,
        total: 29001,
        locale: 'de',
        billing: { name: null, city: null },
      })
      for (const key of ['sentAt', 'cancelledAt', 'termsAcceptedAt', 'invoiceNumber'] as const)
        expect(copy[key] ?? null, key).toBeNull()
      expect(copy.manualPayments ?? []).toEqual([])
      expect(copy.payments ?? []).toEqual([])
      expect(copy.number).toBe(
        `Z-${new Date(copy.createdAt).getFullYear()}-${String(copy.id).padStart(4, '0')}`,
      )
      expect(copy.number).not.toBe(source.number)
      expect(lineContent(copy)).toEqual(lineContent(source))

      // The source keeps everything.
      expect(await stored(sent)).toMatchObject({
        status: 'sent',
        paymentStatus: 'paid',
        invoiceNumber: 'RE-2026-0003',
        sentAt: source.sentAt,
        number: source.number,
      })
    })

    it('a cancelled bill becomes a draft that can be sent again', async () => {
      const cancelled = await update(await send(await draft()), { status: 'cancelled' })
      const copy = await duplicate(cancelled)
      expect(copy).toMatchObject({ status: 'draft', paymentStatus: 'unpaid', total: 34511 })
      expect(copy.sentAt ?? null).toBeNull()
      expect(copy.cancelledAt ?? null).toBeNull()
      const sentAgain = await send(copy)
      expect(sentAgain.status).toBe('sent')
      expect(sentAgain.sentAt).toBeTruthy()
    })
  })
})
