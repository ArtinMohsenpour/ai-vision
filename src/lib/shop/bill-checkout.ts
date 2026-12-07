import type { PayloadRequest } from 'payload'
import { authTransaction } from '@/lib/customer-auth/transaction'
import { lockBill } from './bill-lock'
import { localizedPath } from '@/i18n/routing'
import type { Bill, Customer } from '@/payload-types'
import { billCharge, billDiscount } from './bill-pricing'
import { billPayable } from './bill-visibility'
import {
  SESSION_SECONDS,
  stripeCustomerFor,
  type CheckoutDeps,
  type CheckoutResult,
} from './checkout'
import { vatRateOf } from './config'
import { billLabels } from './labels'

export type BillCheckoutInput = {
  customer: Customer
  billId: number
  locale: 'de' | 'en'
  origin: string
  termsAccepted: boolean
}

type Payment = NonNullable<Bill['payments']>[number]

const system = { overrideAccess: true, context: { shopSystem: true } } as const

/** An open session Stripe still takes payment on. */
const isLive = (payment: Payment, now: Date) =>
  payment.status === 'open' &&
  Boolean(payment.checkoutSessionId) &&
  Boolean(payment.expiresAt) &&
  new Date(payment.expiresAt!) > now

/**
 * Opens a Stripe Checkout Session for the balance due of the customer's sent bill, or returns the
 * open one. Amounts come only from the stored bill; the browser supplies the bill ID and the terms
 * checkbox. A bill has at most one open session, and its amount is the balance due.
 */
export async function createBillCheckout(
  deps: CheckoutDeps,
  input: BillCheckoutInput,
): Promise<CheckoutResult> {
  if (!input.termsAccepted) return { error: 'termsRequired' }
  return authTransaction(deps.payload, async (req) => {
    await lockBill(req, input.billId)
    return checkoutLockedBill(deps, input, req)
  })
}

async function checkoutLockedBill(
  deps: CheckoutDeps,
  input: BillCheckoutInput,
  req: PayloadRequest,
): Promise<CheckoutResult> {
  const bill = await deps.payload.findByID({
    req,
    collection: 'bills',
    id: input.billId,
    depth: 0,
    overrideAccess: true,
    disableErrors: true,
  })
  const owner = bill && (typeof bill.customer === 'object' ? bill.customer.id : bill.customer)
  // The customer never sees a draft.
  if (!bill || owner !== input.customer.id || bill.status === 'draft') return { error: 'notFound' }
  // The same rule as the Pay button: sent, at least Stripe's minimum due, nothing pending.
  if (!billPayable(bill)) return { error: 'nothingDue' }
  const balanceDue = bill.balanceDue ?? 0
  let payments = bill.payments ?? []
  if (!deps.stripe) return { error: 'unavailable' }
  const stripe = deps.stripe

  const now = deps.now?.() ?? new Date()
  const live = payments.filter((payment) => isLive(payment, now))
  const reusable = live.find((payment) => payment.amount === balanceDue && payment.checkoutUrl)
  // A session for another amount (a bank transfer was recorded meanwhile) must not take money.
  const stale = live.filter((payment) => payment !== reusable)
  if (stale.length) {
    for (const payment of stale) await stripe.expireCheckoutSession(payment.checkoutSessionId!)
    payments = payments.map((payment) =>
      stale.includes(payment) ? { ...payment, status: 'expired' as const } : payment,
    )
    await deps.payload.update({
      collection: 'bills',
      id: bill.id,
      data: { payments },
      req,
      ...system,
    })
  }
  if (reusable?.checkoutUrl) return { url: reusable.checkoutUrl }

  const vatRate = vatRateOf(String(bill.vatRate ?? 0))
  const labels = billLabels(input.locale, vatRate)
  const lines = billCharge(
    {
      number: bill.number ?? `#${bill.id}`,
      lines: bill.lines.map((line) => ({ ...line, lineTotal: line.lineTotal ?? 0 })),
      vatRate,
      vat: bill.vat ?? 0,
      total: bill.total ?? 0,
      amountPaid: bill.amountPaid ?? 0,
      balanceDue,
    },
    labels,
  )
  const discount = billDiscount(
    { amountPaid: bill.amountPaid ?? 0, discount: bill.discount },
    labels,
  )
  const amount = lines.reduce((sum, line) => sum + line.amount, 0) - (discount?.amount ?? 0)
  if (amount !== balanceDue)
    throw new Error(`Bill ${bill.id}: Stripe lines sum to ${amount}, balance due is ${balanceDue}`)

  const stripeCustomerId = await stripeCustomerFor(
    { payload: deps.payload, stripe },
    input.customer,
    req,
  )
  const path = localizedPath(input.locale, `/account/payments/${bill.id}`)
  const session = await stripe.createCheckoutSession(
    {
      stripeCustomerId,
      lines,
      discount,
      reference: { type: 'bill', id: bill.id },
      kind: 'bill',
      locale: input.locale,
      successUrl: `${input.origin}${path}?checkout=return`,
      cancelUrl: `${input.origin}${path}`,
      expiresAt: Math.floor(now.getTime() / 1000) + SESSION_SECONDS,
    },
    `bill-${bill.id}-${payments.length}`,
  )
  await deps.payload.update({
    collection: 'bills',
    id: bill.id,
    data: {
      payments: [
        ...payments,
        {
          status: 'open',
          amount,
          refunded: 0,
          checkoutSessionId: session.id,
          checkoutUrl: session.url,
          expiresAt: new Date(session.expiresAt * 1000).toISOString(),
        },
      ],
      termsAcceptedAt: now.toISOString(),
      locale: input.locale,
    },
    req,
    ...system,
  })
  return { url: session.url }
}
