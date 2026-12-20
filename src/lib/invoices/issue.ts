import { ValidationError, type Payload, type PayloadRequest } from 'payload'

import { authTransaction } from '@/lib/customer-auth/transaction'
import { lockBill } from '@/lib/shop/bill-lock'
import { deferAfterCommit } from '@/lib/shop/defer'
import { lockMaintenance } from '@/lib/shop/maintenance'
import { berlinDay } from '@/lib/shop/discount'
import type { Bill, Customer, Invoice, Order } from '@/payload-types'
import {
  billParts,
  buyerFrom,
  composeInvoice,
  invoiceKindFor,
  orderParts,
  serviceDateFor,
  taxTreatment,
} from './compose'
import { formatInvoiceNumber, invoiceRange, isFirstRealRange, nextInvoiceNumber } from './number'
import { readSeller } from './seller'
import { ensureInvoicePdf } from './storage'
import type { Deduction, DocumentParts } from './types'

/*
 * Invoices for payments (docs/superpowers/specs/2026-12-07-invoices-design.md §4). Called from the
 * `afterChange` hooks of orders and bills, inside the transaction that records the payment, so a
 * payment and its invoice commit together.
 */

export type InvoiceTarget = { type: 'order'; doc: Order } | { type: 'bill'; doc: Bill }

export type InvoiceProblem =
  'sellerMissing' | 'taxMismatch' | 'buyerMissing' | 'refund' | 'notTicked' | 'beforeInvoicing'

type StripePayment = NonNullable<Order['payments']>[number]
type TransferRow = NonNullable<Order['manualPayments']>[number]

/** One payment that may get an invoice. */
export type PaymentRef = {
  key: string
  amount: number
  paidAt: string
  method: Invoice['paymentMethod']
  testMode: boolean
  /** The transfer row's ID, to link the invoice back to it. */
  rowId: string | null
  ticked: boolean
  depositNet?: number
}

/*
 * Payload merges a nested call's `context` into the shared `req.context` and keeps it there.
 * Calls that need no context pass none; the one that needs `shopSystem` restores the flag
 * afterwards, so the admin's own save never turns into a system write.
 */
const asSystem = { overrideAccess: true } as const

async function withShopSystem<T>(req: PayloadRequest, work: () => Promise<T>): Promise<T> {
  const before = req.context.shopSystem
  try {
    return await work()
  } finally {
    // Only the flag: the nested hooks may have changed other context values on purpose.
    if (before === undefined) delete req.context.shopSystem
    else req.context.shopSystem = before
  }
}

export const relationId = (value: unknown): number | null =>
  typeof value === 'number'
    ? value
    : value && typeof value === 'object' && 'id' in value && typeof value.id === 'number'
      ? value.id
      : null

/** Until launch every Stripe key is a test key; without a key the shop is not live either. */
export const stripeTestMode = () => !process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_')

export function paymentKeyFor(
  target: InvoiceTarget,
  payment: { checkoutSessionId?: string | null; id?: string | null },
  manual: boolean,
): string {
  return manual
    ? `manual:${target.type}:${target.doc.id}:${payment.id ?? ''}`
    : `stripe:${payment.checkoutSessionId ?? ''}`
}

/** Every paid Stripe payment and every bank transfer of the document, oldest first. */
export function paymentsOf(target: InvoiceTarget): PaymentRef[] {
  const doc = target.doc
  const stripe = ((doc.payments ?? []) as (StripePayment | NonNullable<Bill['payments']>[number])[])
    .filter((payment) => payment.status === 'paid' && payment.checkoutSessionId)
    .map((payment) => ({
      key: paymentKeyFor(target, payment, false),
      amount: payment.amount,
      paidAt: payment.paidAt ?? doc.updatedAt,
      method: 'stripe' as const,
      testMode: !payment.checkoutSessionId!.startsWith('cs_live_'),
      rowId: null,
      ticked: true,
      ...(target.type === 'order' &&
      'kind' in payment &&
      payment.kind === 'deposit' &&
      typeof target.doc.snapshot.depositNet === 'number'
        ? { depositNet: target.doc.snapshot.depositNet }
        : {}),
    }))
  const transfers = ((doc.manualPayments ?? []) as TransferRow[])
    .filter((row) => row.id)
    .map((row) => ({
      key: paymentKeyFor(target, row, true),
      amount: row.amount ?? 0,
      paidAt: row.date,
      method: (row.method === 'other' ? 'other' : 'bank_transfer') as Invoice['paymentMethod'],
      testMode: row.testMode !== false,
      rowId: row.id!,
      ticked: row.issueInvoice === true,
    }))
  return [...stripe, ...transfers].sort((a, b) => a.paidAt.localeCompare(b.paidAt))
}

/** Payments this change made invoiceable: newly paid in Stripe, or newly ticked transfers. */
function newlyInvoiceable(target: InvoiceTarget, previous: Order | Bill | undefined): PaymentRef[] {
  const before = previous
    ? new Map(
        paymentsOf({ type: target.type, doc: previous } as InvoiceTarget).map((payment) => [
          payment.key,
          payment,
        ]),
      )
    : new Map<string, PaymentRef>()
  return paymentsOf(target).filter((payment) => payment.ticked && !before.get(payment.key)?.ticked)
}

const documentCancelled = (target: InvoiceTarget) => target.doc.status === 'cancelled'

async function invoicesOfDocument(
  req: PayloadRequest | undefined,
  payload: Payload,
  target: InvoiceTarget,
) {
  const { docs } = await payload.find({
    collection: 'invoices',
    where: { [target.type]: { equals: target.doc.id } },
    sort: 'issuedAt',
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  return docs
}

const partsOf = (target: InvoiceTarget): DocumentParts =>
  target.type === 'order' ? orderParts(target.doc) : billParts(target.doc)

async function customerOf(payload: Payload, target: InvoiceTarget, req?: PayloadRequest) {
  const id = relationId(target.doc.customer)
  if (id === null) return null
  return payload
    .findByID({
      collection: 'customers',
      id,
      depth: 0,
      overrideAccess: true,
      disableErrors: true,
      req,
    })
    .then((customer) => customer as Customer | null)
}

/**
 * Issues an invoice for each payment, oldest first, skipping payments that already have one.
 * Nothing is issued while seller details are missing or the tax status does not match, for a
 * cancelled document, for a payment beyond the amount owed, or without a buyer address
 * (`invoiceStatus` reports why). Transfer rows get a link to their invoice.
 */
export async function issueFor(
  req: PayloadRequest,
  target: InvoiceTarget,
  payments: PaymentRef[],
): Promise<{ issued: Invoice[]; doc: Order | Bill }> {
  const none = { issued: [], doc: target.doc }
  if (!payments.length || documentCancelled(target)) return none
  const settings = await readSeller(req.payload, req)
  if ('missing' in settings) return none
  const parts = partsOf(target)
  const tax = taxTreatment(settings.seller.smallBusiness, parts.vatRate, parts.reverseCharge)
  if ('problem' in tax) return none
  const customer = await customerOf(req.payload, target, req)
  const buyer = customer && buyerFrom(target.doc.billing, customer)
  if (!customer || !buyer) return none

  const existing = await invoicesOfDocument(req, req.payload, target)
  const done = new Set(existing.map((invoice) => invoice.paymentKey))
  const earlier: Deduction[] = existing.map((invoice) => ({
    number: invoice.number,
    issuedAt: invoice.issuedAt,
    amounts: (invoice.data as { due: Deduction['amounts'] }).due,
  }))
  let invoiced = existing.reduce((sum, invoice) => sum + invoice.amount, 0)
  const issued: Invoice[] = []
  const links = new Map<string, number>()

  for (const payment of payments) {
    if (done.has(payment.key)) continue
    const kind = invoiceKindFor(parts.document.gross, invoiced, payment.amount)
    if (kind === 'overpaid') continue
    const issuedAt = new Date().toISOString()
    const year = Number(berlinDay(issuedAt).slice(0, 4))
    const range = invoiceRange(settings.prefix, year, payment.testMode)
    const start = !payment.testMode && (await isFirstRealRange(req)) ? settings.firstNumber : 1
    const number = formatInvoiceNumber(range, await nextInvoiceNumber(req, range, start))
    const data = composeInvoice({
      kind,
      number,
      testMode: payment.testMode,
      locale: target.doc.locale === 'en' ? 'en' : 'de',
      issuedAt,
      paidAt: payment.paidAt,
      paymentMethod: payment.method,
      seller: settings.seller,
      buyer,
      parts,
      taxNote: tax.note,
      earlier: kind === 'final' ? earlier : [],
      amount: payment.amount,
      depositNet: kind === 'deposit' ? payment.depositNet : undefined,
      serviceDate: serviceDateFor(
        target.type === 'order'
          ? { type: 'order', order: target.doc }
          : { type: 'bill', bill: target.doc },
        kind,
      ),
    })
    const invoice = await req.payload.create({
      collection: 'invoices',
      data: {
        number,
        kind,
        testMode: payment.testMode,
        customer: customer.id,
        [target.type]: target.doc.id,
        paymentKey: payment.key,
        issuedAt,
        paidAt: payment.paidAt,
        paymentMethod: payment.method,
        locale: data.locale,
        data,
        amount: payment.amount,
      },
      req,
      ...asSystem,
    })
    issued.push(invoice)
    // Drawn once the payment's transaction has committed; a download draws it otherwise.
    await deferAfterCommit(async () => {
      await ensureInvoicePdf(req.payload, invoice.id).catch((error: unknown) => {
        req.payload.logger.error(
          { err: error, invoice: invoice.id },
          'Invoice PDF could not be stored',
        )
      })
    }, req.payload.logger)
    done.add(payment.key)
    invoiced += payment.amount
    earlier.push({ number, issuedAt, amounts: data.due })
    if (payment.rowId) links.set(payment.rowId, invoice.id)
  }

  if (!links.size) return { issued, doc: target.doc }
  const rows = ((target.doc.manualPayments ?? []) as TransferRow[]).map((row) =>
    row.id && links.has(row.id) ? { ...row, invoice: links.get(row.id)! } : row,
  )
  // Only the system may link an invoice to a transfer row (guardTransferRows).
  const doc = await withShopSystem(req, () =>
    req.payload.update({
      collection: target.type === 'order' ? 'orders' : 'bills',
      id: target.doc.id,
      data: { manualPayments: rows },
      depth: 0,
      req,
      overrideAccess: true,
      context: { shopSystem: true },
    }),
  )
  return { issued, doc }
}

/** The `afterChange` entry: invoices for the payments this change made invoiceable. */
export function issueInvoices(
  req: PayloadRequest,
  target: InvoiceTarget,
  previous: Order | Bill | undefined,
) {
  return issueFor(req, target, newlyInvoiceable(target, previous))
}

/** Each payment of the document with its invoice, or why it has none. */
export async function invoiceStatus(
  payload: Payload,
  target: InvoiceTarget,
  req?: PayloadRequest,
): Promise<
  {
    key: string
    amount: number
    paidAt: string
    invoice: { id: number; number: string } | null
    problem: InvoiceProblem | null
  }[]
> {
  const payments = paymentsOf(target)
  if (!payments.length) return []
  const existing = await invoicesOfDocument(req, payload, target)
  const byKey = new Map(existing.map((invoice) => [invoice.paymentKey, invoice]))
  const settings = await readSeller(payload, req)
  const parts = partsOf(target)
  const tax =
    'missing' in settings
      ? null
      : taxTreatment(settings.seller.smallBusiness, parts.vatRate, parts.reverseCharge)
  const customer = await customerOf(payload, target, req)
  const buyer = customer && buyerFrom(target.doc.billing, customer)
  const since = 'missing' in settings ? null : settings.invoicingSince
  let invoiced = existing.reduce((sum, invoice) => sum + invoice.amount, 0)

  return payments.map((payment) => {
    const invoice = byKey.get(payment.key)
    if (invoice)
      return {
        ...pick(payment),
        invoice: { id: invoice.id, number: invoice.number },
        problem: null,
      }
    let problem: InvoiceProblem | null = null
    if (!payment.ticked) problem = 'notTicked'
    else if (documentCancelled(target)) problem = 'refund'
    else if (invoiceKindFor(parts.document.gross, invoiced, payment.amount) === 'overpaid')
      problem = 'refund'
    else if ('missing' in settings) problem = 'sellerMissing'
    else if (tax && 'problem' in tax) problem = 'taxMismatch'
    else if (!buyer) problem = 'buyerMissing'
    else if (since && payment.paidAt < since) problem = 'beforeInvoicing'
    if (!problem) invoiced += payment.amount
    return { ...pick(payment), invoice: null, problem }
  })
}

const pick = (payment: PaymentRef) => ({
  key: payment.key,
  amount: payment.amount,
  paidAt: payment.paidAt,
})

/**
 * The bank-transfer rows to save. Rows with an invoice keep their stored values and cannot be
 * removed (also when an older version is restored); only the system links invoices; new rows note
 * whether Stripe runs in test mode; ticking "Issue invoice" needs a buyer address.
 */
export async function guardTransferRows(
  req: PayloadRequest,
  input: {
    incoming: TransferRow[] | null | undefined
    stored: TransferRow[] | null | undefined
    billing: Order['billing'] | Bill['billing'] | null | undefined
    customer: unknown
    collection: 'orders' | 'bills'
  },
): Promise<TransferRow[]> {
  const stored = input.stored ?? []
  const rows = (input.incoming ?? []).map((row) => ({ ...row }))
  const isSystem = req.context.shopSystem === true
  stored.forEach((old, index) => {
    if (relationId(old.invoice) === null) return
    const at = rows.findIndex((row) => row.id === old.id)
    if (at === -1) rows.splice(Math.min(index, rows.length), 0, { ...old })
    else rows[at] = { ...old }
  })
  let newlyTicked = false
  for (const row of rows) {
    const before = stored.find((old) => old.id && old.id === row.id)
    if (!isSystem) row.invoice = before?.invoice ?? null
    row.testMode = before ? (before.testMode ?? stripeTestMode()) : stripeTestMode()
    if (row.issueInvoice && relationId(row.invoice) === null && !before?.issueInvoice)
      newlyTicked = true
  }
  if (newlyTicked) {
    const id = relationId(input.customer)
    const customer =
      id === null
        ? null
        : await req.payload.findByID({
            collection: 'customers',
            id,
            depth: 0,
            overrideAccess: true,
            disableErrors: true,
            req,
          })
    if (!customer || !buyerFrom(input.billing, customer))
      throw new ValidationError({
        collection: input.collection,
        errors: [
          {
            path: 'manualPayments',
            message:
              "Add the customer's billing address before issuing an invoice (name or company, street, postal code and city in their profile).",
          },
        ],
      })
  }
  return rows
}

/** Refuses deleting a document with real invoices; test invoices are removed with it. */
export async function guardInvoicedDelete(
  req: PayloadRequest,
  type: 'order' | 'bill',
  id: number | string,
) {
  const { docs } = await req.payload.find({
    collection: 'invoices',
    where: { [type]: { equals: id } },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  if (docs.some((invoice) => !invoice.testMode))
    throw new ValidationError({
      collection: type === 'order' ? 'orders' : 'bills',
      errors: [
        {
          path: 'invoices',
          message: `This ${type} has invoices and is kept for 8 years. It cannot be deleted.`,
        },
      ],
    })
  if (docs.length)
    await req.payload.delete({
      collection: 'invoices',
      where: { id: { in: docs.map((invoice) => invoice.id) } },
      req,
      ...asSystem,
    })
}

const PROBLEM_TEXT: Record<InvoiceProblem | 'pending', string> = {
  sellerMissing: 'fill in Shop settings → Invoice details, then use "Create missing invoices"',
  taxMismatch: 'the VAT does not match the § 19 setting in Shop settings → Invoice details',
  buyerMissing: "add the customer's billing address (name or company, street, postal code, city)",
  refund: 'money on a cancelled order or bill, or more than was owed – refund or check it',
  notTicked: 'tick "Issue invoice" on this bank transfer when it is right',
  beforeInvoicing: 'paid before invoicing started – not invoiced here',
  pending: 'being created',
}

const ownerEuros = new Intl.NumberFormat('en-IE', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
})

/** One line for the owner: the payment's invoice, or why it has none. */
export function invoiceStatusText(entry: {
  amount: number
  invoice: { id: number; number: string } | null
  problem: InvoiceProblem | null
}): string {
  const amount = ownerEuros.format(entry.amount / 100)
  return entry.invoice
    ? `Invoice ${entry.invoice.number} (${amount})`
    : `No invoice for ${amount}: ${PROBLEM_TEXT[entry.problem ?? 'pending']}`
}

/**
 * Issues the invoices that are still missing, for payments made since invoicing started (for
 * example while seller details were incomplete). Older payments are never invoiced here. Each
 * order or bill is handled in its own transaction, under its lock.
 */
export async function issueMissingInvoices(payload: Payload): Promise<{ issued: number }> {
  const settings = await readSeller(payload)
  if ('missing' in settings || !settings.invoicingSince) return { issued: 0 }
  const since = settings.invoicingSince
  const due = (target: InvoiceTarget) =>
    paymentsOf(target).filter((payment) => payment.ticked && payment.paidAt >= since)
  let issued = 0
  for (const type of ['order', 'bill'] as const) {
    const collection = type === 'order' ? 'orders' : 'bills'
    const { docs } = await payload.find({
      collection,
      where: { amountPaid: { greater_than: 0 } },
      depth: 0,
      pagination: false,
      overrideAccess: true,
    })
    for (const doc of docs) {
      const target = { type, doc } as InvoiceTarget
      const candidates = due(target)
      if (!candidates.length) continue
      const done = new Set(
        (await invoicesOfDocument(undefined, payload, target)).map((invoice) => invoice.paymentKey),
      )
      if (candidates.every((payment) => done.has(payment.key))) continue
      issued += await authTransaction(payload, async (req) => {
        if (type === 'order') await lockMaintenance(req, doc.id)
        else await lockBill(req, doc.id)
        const fresh = await payload.findByID({
          collection,
          id: doc.id,
          depth: 0,
          overrideAccess: true,
          req,
        })
        const freshTarget = { type, doc: fresh } as InvoiceTarget
        return (await issueFor(req, freshTarget, due(freshTarget))).issued.length
      })
    }
  }
  return { issued }
}
