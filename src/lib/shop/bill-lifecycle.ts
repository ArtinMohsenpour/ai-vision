import {
  APIError,
  ValidationError,
  type CollectionAfterChangeHook,
  type CollectionBeforeChangeHook,
  type CollectionBeforeDeleteHook,
  type CollectionBeforeValidateHook,
  type Payload,
  type PayloadRequest,
} from 'payload'

import type { Bill } from '@/payload-types'
import { lockBill } from './bill-lock'
import { BillLineError, billTotals, billVatRate, lineTotal } from './bill-pricing'
import { billHasPaymentActivity, STRIPE_MINIMUM } from './bill-visibility'
import { guardInvoicedDelete, guardTransferRows } from '@/lib/invoices/issue'
import { readShopSettings } from './config'
import type { DiscountTerms } from './discount'
import {
  billProblemMessage,
  dateProblem,
  lockDiscountCode,
  termsOf,
  usedBy,
  type DiscountProblem,
} from './discount-codes'
import { deferAfterCommit } from './defer'
import { documentNumber } from './numbering'
import { paymentState } from './payment-state'
import { stripeGateway } from './stripe'
import type { VatRate } from './types'

/*
 * The life of a payment request (docs/superpowers/specs/2026-11-28-quote-requests-and-bills-design.md §4):
 * draft (edit freely, totals recalculate) → sent (content and amounts locked; payments recorded)
 * → cancelled (only while unpaid; final).
 */

type Line = Bill['lines'][number]
type Payment = NonNullable<Bill['payments']>[number]

/** Stripe's minimum charge and the largest total a bill may have, in cents. */
const MIN_TOTAL = STRIPE_MINIMUM
const MAX_TOTAL = 10_000_000

/** Written only by checkout and Stripe webhooks (`context.shopSystem`), never by the admin. */
const SYSTEM_FIELDS = [
  'payments',
  'billing',
  'termsAcceptedAt',
  'locale',
  'sentAt',
  'cancelledAt',
] as const satisfies readonly (keyof Bill)[]

const emptySystemFields = (): Pick<Bill, (typeof SYSTEM_FIELDS)[number]> => ({
  payments: [],
  billing: {},
  termsAcceptedAt: null,
  locale: 'de',
  sentAt: null,
  cancelledAt: null,
})

/** What the customer agreed to see: kept as stored once a bill is sent, whoever writes. */
const CONTENT_FIELDS = [
  'customer',
  'quoteRequest',
  'title',
  'description',
  'servicePeriod',
  'lines',
  'discountCode',
  'discount',
  'vatMode',
  'subtotal',
  'vatRate',
  'vat',
  'total',
] as const satisfies readonly (keyof Bill)[]

function pick<T, K extends keyof T>(source: T, keys: readonly K[]): Pick<T, K> {
  return Object.fromEntries(keys.map((key) => [key, source[key]])) as Pick<T, K>
}

const refuse = (path: string, message: string) =>
  new ValidationError({ collection: 'bills', errors: [{ path, message }] })

const relationId = (value: unknown): number | null => {
  if (typeof value === 'number') return value
  if (value && typeof value === 'object' && 'id' in value && typeof value.id === 'number')
    return value.id
  return null
}

/** The line total, or null for a line with missing or invalid numbers. */
function validLineTotal(line: Line): number | null {
  try {
    return lineTotal(line)
  } catch (error) {
    if (error instanceof BillLineError) return null
    throw error
  }
}

/**
 * Totals of a draft. Payload validates fields after this hook, so an incomplete line gets no line
 * total and is left out of the sums here; field validation reports it to the admin.
 */
function draftTotals(lines: readonly Line[], vatRate: VatRate, terms: DiscountTerms | null) {
  const lineTotals = lines.map(validLineTotal)
  const valid = lines.filter((_, index) => lineTotals[index] !== null)
  const { subtotal, discount, vat, total } = billTotals(valid, vatRate, terms)
  return { lineTotals, subtotal, discount, vat, total }
}

/**
 * The terms of the discount code chosen on a draft, checked now: switched off, ended or (single
 * use) held by an order or another sent bill refuses the save. A code that starts later may wait
 * on a draft, not on a sent bill. Sending holds the code's lock, so two bills never both take it.
 */
async function draftDiscount(
  req: PayloadRequest,
  codeId: number | null,
  billId: number | undefined,
  sending: boolean,
): Promise<DiscountTerms | null> {
  if (codeId === null) return null
  if (sending) await lockDiscountCode(req, codeId)
  const code = await req.payload.findByID({
    collection: 'discount-codes',
    id: codeId,
    depth: 0,
    overrideAccess: true,
    disableErrors: true,
    req,
  })
  const now = new Date()
  let problem: DiscountProblem | null = dateProblem(code, now)
  if (problem === 'notStarted' && !sending) problem = null
  if (!problem && code?.usage === 'single') {
    const holders = await usedBy(req.payload, code.id, now, { billId }, req)
    if (holders.orders.length || holders.bills.length) problem = 'used'
  }
  if (problem || !code)
    throw refuse(
      'discountCode',
      billProblemMessage(problem ?? 'invalid', code?.code ?? `#${codeId}`),
    )
  return termsOf(code)
}

function assertSendable(lines: readonly Line[], total: number) {
  if (!lines.length) throw refuse('lines', 'A bill needs at least one line before it can be sent.')
  lines.forEach((line, index) => {
    try {
      lineTotal(line)
    } catch (error) {
      if (!(error instanceof BillLineError)) throw error
      throw refuse('lines', `Line ${index + 1}: ${error.message}. Fix it before sending.`)
    }
  })
  if (total < MIN_TOTAL || total > MAX_TOTAL)
    throw refuse('lines', 'A bill can be sent only with a total between 0,50 € and 100.000 €.')
}

/** Takes the customer from the chosen quote request, and refuses a request of another customer. */
export const billBeforeValidate: CollectionBeforeValidateHook<Bill> = async ({
  data,
  operation,
  originalDoc,
  req,
}) => {
  // Once sent, customer and request keep their stored values (billBeforeChange). On create
  // Payload passes an empty `originalDoc`, so the operation decides.
  if (!data || (operation === 'update' && originalDoc?.status !== 'draft')) return data
  const requestId = relationId(
    data.quoteRequest === undefined ? originalDoc?.quoteRequest : data.quoteRequest,
  )
  if (requestId === null) return data
  const request = await req.payload.findByID({
    collection: 'quote-requests',
    id: requestId,
    depth: 0,
    select: { customer: true },
    overrideAccess: true,
    disableErrors: true,
    req,
  })
  const customer = relationId(data.customer === undefined ? originalDoc?.customer : data.customer)
  if (!request) {
    if (customer === null)
      throw refuse('quoteRequest', 'The quote request was not found. Choose a customer.')
    // With a customer chosen, the field's own validation reports the missing request.
    return data
  }
  const owner = relationId(request.customer)
  if (customer === null) data.customer = owner ?? undefined
  else if (customer !== owner)
    throw refuse('quoteRequest', 'The quote request belongs to another customer.')
  return data
}

/**
 * Enforces the lifecycle on every write: system fields only from the system, totals recalculated
 * while draft and frozen once sent, allowed status changes only, payment state derived.
 */
export const billBeforeChange: CollectionBeforeChangeHook<Bill> = async ({
  data,
  operation,
  originalDoc,
  req,
}) => {
  const stored = operation === 'update' ? originalDoc : undefined
  const from = stored?.status ?? 'draft'
  const to = data.status ?? from

  if (req.context.shopSystem !== true)
    Object.assign(data, stored ? pick(stored, SYSTEM_FIELDS) : emptySystemFields())

  // Draft numbers are editable. Clearing one restores this bill's automatic reference.
  if (stored && from !== 'draft') {
    data.number = stored.number || documentNumber('Z', stored.createdAt, stored.id)
  } else {
    const automatic = stored ? documentNumber('Z', stored.createdAt, stored.id) : null
    const number = data.number === undefined ? stored?.number : data.number?.trim()
    if (number && number !== automatic && /^Z-\d{4}-\d{4,}$/.test(number))
      throw refuse(
        'number',
        'This format is reserved for automatic numbers. Leave blank or use a different reference.',
      )
    data.number = number || automatic
  }

  if (from === 'cancelled' && to !== 'cancelled')
    throw refuse('status', 'Cancelled bills cannot be changed.')
  if (from === 'sent' && to === 'draft')
    throw refuse('status', 'Sent bills cannot go back to draft. Cancel it and create a new one.')
  if (from === 'draft' && to === 'cancelled')
    throw refuse('status', 'Delete a draft instead of cancelling it.')
  if (to === 'draft' && data.manualPayments?.length)
    throw refuse('manualPayments', 'Record payments only on sent bills.')

  if (from === 'draft') {
    const { vatRate: shopRate } = await readShopSettings(req.payload)
    const vatRate = billVatRate(data.vatMode ?? 'shop', shopRate)
    const lines = data.lines ?? []
    const codeId = relationId(
      data.discountCode === undefined ? stored?.discountCode : data.discountCode,
    )
    const terms = await draftDiscount(req, codeId, stored?.id, to === 'sent')
    const { lineTotals, subtotal, discount, vat, total } = draftTotals(lines, vatRate, terms)
    data.lines = lines.map((line, index) => ({ ...line, lineTotal: lineTotals[index] }))
    Object.assign(data, { subtotal, vatRate, vat, total })
    data.discountCode = codeId
    data.discount = discount
      ? {
          code: discount.code,
          percent: discount.percent,
          maxAmount: discount.maxAmount,
          amount: discount.amount,
        }
      : { code: null, percent: null, maxAmount: null, amount: 0 }
    if (to === 'sent') {
      // Reverse charge replaces the 19 % the shop would charge; a small business charges none.
      if (data.vatMode === 'reverse_charge' && shopRate === 0)
        throw refuse('vatMode', 'Reverse charge only applies while you charge 19 % VAT.')
      if (data.vatMode === 'reverse_charge') {
        const customerId = relationId(data.customer)
        const customer =
          customerId === null
            ? null
            : await req.payload.findByID({
                collection: 'customers',
                id: customerId,
                depth: 0,
                overrideAccess: true,
                disableErrors: true,
                req,
              })
        if (!customer?.vatId?.trim())
          throw refuse(
            'vatMode',
            "Add the customer's VAT ID before sending a reverse-charge bill (in their profile).",
          )
      }
      assertSendable(lines, total)
      // A system write (test fixtures) may bring its own date; the admin's is reset above.
      data.sentAt ||= new Date().toISOString()
    }
  } else if (stored) {
    Object.assign(data, pick(stored, CONTENT_FIELDS))
    // Restoring an older version must not undo money already received (Payload sets this flag).
    if (req.context.isRestoringVersion === true) data.manualPayments = stored.manualPayments
  }
  // The field may be left empty for a quote request (billBeforeValidate fills it); the column may not.
  if (relationId(data.customer) === null)
    throw refuse('customer', 'Choose a customer or a quote request.')

  // Invoiced bank transfers stay as they are (also when an older version is restored).
  data.manualPayments = await guardTransferRows(req, {
    incoming: data.manualPayments,
    stored: stored?.manualPayments,
    billing: data.billing,
    customer: data.customer,
    collection: 'bills',
  })

  const payments: Payment[] = data.payments ?? []
  const state = paymentState(
    data.total ?? 0,
    payments.map(({ status, amount, refunded }) => ({ status, amount, refunded: refunded ?? 0 })),
    (data.manualPayments ?? []).map((payment) => ({ amount: payment.amount ?? 0 })),
  )
  if (from === 'sent' && to === 'cancelled') {
    if (
      (stored?.amountPaid ?? 0) > 0 ||
      state.amountPaid > 0 ||
      payments.some((payment) => payment.status === 'pending')
    )
      throw refuse('status', 'Only unpaid bills can be cancelled.')
    data.cancelledAt ||= new Date().toISOString()
  }
  Object.assign(data, state)
  return data
}

/**
 * Best effort: a session that stays open would still take money (for a cancelled bill, or the old
 * amount after a bank transfer). Stripe's `checkout.session.expired` event then updates the entry.
 */
async function expireSessions(
  payload: Payload,
  billId: number,
  sessionIds: readonly string[],
  reason: string,
) {
  const stripe = stripeGateway()
  if (!stripe) {
    payload.logger.error(
      `Stripe is not configured; open sessions of bill ${billId} (${reason}) stay open: ${sessionIds.join(', ')}`,
    )
    return
  }
  for (const sessionId of sessionIds) {
    try {
      await stripe.expireCheckoutSession(sessionId)
    } catch (error) {
      payload.logger.error(
        { err: error },
        `Could not expire Stripe session ${sessionId} of bill ${billId} (${reason})`,
      )
    }
  }
}

/** Open Stripe sessions of the bill, optionally only those `matching`. */
const openSessions = (doc: Bill, matching: (payment: Payment) => boolean = () => true) =>
  (doc.payments ?? []).flatMap((payment) =>
    payment.status === 'open' && payment.checkoutSessionId && matching(payment)
      ? [payment.checkoutSessionId]
      : [],
  )

/**
 * Numbers new bills and, after the write commits, closes Stripe sessions that must not take money
 * any more: every open one when a bill is cancelled, and those for another amount when the balance
 * due of a sent bill changed (for example a bank transfer was recorded). This hook never writes
 * the payments; Stripe's `expired` event does.
 */
export const billAfterChange: CollectionAfterChangeHook<Bill> = async ({
  doc,
  operation,
  previousDoc,
  req,
}) => {
  // Decided per document: bulk updates run in parallel on one shared `req.context`.
  if (operation === 'update' && previousDoc?.status === 'sent') {
    let stale: string[] = []
    let reason = ''
    if (doc.status === 'cancelled') {
      stale = openSessions(doc)
      reason = 'cancelled'
    } else if (doc.status === 'sent' && (previousDoc.balanceDue ?? 0) !== (doc.balanceDue ?? 0)) {
      const balanceDue = doc.balanceDue ?? 0
      stale = openSessions(doc, (payment) => payment.amount !== balanceDue)
      reason = `balance due changed to ${balanceDue} cents`
    }
    if (stale.length)
      await deferAfterCommit(
        () => expireSessions(req.payload, doc.id, stale, reason),
        req.payload.logger,
      )
  }

  if (operation !== 'create' || doc.number) return doc
  const number = documentNumber('Z', doc.createdAt, doc.id)
  await req.payload.update({
    collection: 'bills',
    id: doc.id,
    data: { number },
    overrideAccess: true,
    context: { shopSystem: true },
    req,
  })
  return { ...doc, number }
}

/** Keep bills with payment history so transfers and Stripe events remain attributable. */
export const billBeforeDelete: CollectionBeforeDeleteHook = async ({ id, req }) => {
  // Real invoices keep their bill for 8 years; test invoices go with it.
  await guardInvoicedDelete(req, 'bill', id)
  // The system (test cleanup) may remove anything else.
  if (req.context.shopSystem === true) return
  await lockBill(req, id)
  const bill = await req.payload.findByID({
    collection: 'bills',
    id,
    depth: 0,
    select: {
      paymentStatus: true,
      amountPaid: true,
      amountRefunded: true,
      payments: true,
      manualPayments: true,
    },
    overrideAccess: true,
    req,
  })
  if (billHasPaymentActivity(bill)) {
    throw new APIError(
      'This bill has payment activity. Keep it for reconciliation. If it is unpaid and no payment is processing, choose Cancelled and save.',
      400,
    )
  }
}
