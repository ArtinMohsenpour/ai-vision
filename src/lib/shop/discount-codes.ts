import { sql } from '@payloadcms/db-postgres'
import type { CollectionBeforeDeleteHook, FieldHook, Payload, PayloadRequest } from 'payload'
import { APIError } from 'payload'

import { authDatabase } from '@/lib/customer-auth/transaction'
import type { Bill, DiscountCode, Order } from '@/payload-types'
import {
  discountWindow,
  isDiscountPercent,
  normalizeDiscountCode,
  type DiscountTerms,
} from './discount'

/*
 * Server side of discount codes (docs/shop.md, "Discount codes"). A single-use code is used by one
 * order or one bill in total. An order holds it from checkout until its Stripe page expires
 * unpaid; a bill holds it once sent.
 */

/** Why a code cannot be used right now. Unknown and switched-off codes are both "invalid". */
export type DiscountProblem = 'invalid' | 'notStarted' | 'expired' | 'used'

/** How long a new order without a Stripe payment page yet holds a single-use code. */
const STARTING_MS = 15 * 60 * 1000

/** Advisory lock namespace for discount codes (orders and maintenance use 784521–784522). */
const LOCK_NAMESPACE = 784530

/** The ID of a relationship value (an ID or a populated document). */
export const relationId = (value: unknown): number | null => {
  if (typeof value === 'number') return value
  if (value && typeof value === 'object' && 'id' in value && typeof value.id === 'number')
    return value.id
  return null
}

/** Serializes every use of one code (checkout, sending a bill) until the transaction ends. */
export async function lockDiscountCode(req: PayloadRequest, id: number) {
  await authDatabase(req).execute(
    sql`SELECT pg_advisory_xact_lock(${LOCK_NAMESPACE}::integer, ${id}::integer)`,
  )
}

/** The code the customer or admin typed, or null when no such code exists. */
export async function findDiscountCode(
  payload: Payload,
  value: unknown,
  req?: PayloadRequest,
): Promise<DiscountCode | null> {
  const code = normalizeDiscountCode(value)
  if (!code) return null
  const { docs } = await payload.find({
    collection: 'discount-codes',
    where: { code: { equals: code } },
    depth: 0,
    limit: 1,
    overrideAccess: true,
    req,
  })
  return docs[0] ?? null
}

/** The terms of a stored code. Throws for a record outside the rules (never more than 50 %). */
export function termsOf(code: DiscountCode): DiscountTerms {
  if (!isDiscountPercent(code.percent))
    throw new Error(`Discount code ${code.id} has an invalid percentage`)
  return { code: code.code, percent: code.percent, maxAmount: code.maxDiscount ?? null }
}

/** Switched off, not started or over. Use is checked separately (usedBy). */
export function dateProblem(code: DiscountCode | null, now: Date): DiscountProblem | null {
  if (!code || code.active === false) return 'invalid'
  const window = discountWindow(code, now)
  if (window === 'notStarted') return 'notStarted'
  if (window === 'ended') return 'expired'
  return null
}

/** Money arrived or is on its way (a confirmed, pending or recorded payment). */
export function orderHasMoney(order: Order) {
  return (
    (order.amountPaid ?? 0) > 0 ||
    Boolean(order.manualPayments?.length) ||
    (order.payments ?? []).some(
      (payment) => payment.status === 'paid' || payment.status === 'pending',
    )
  )
}

/** An order holds its code while money moved, a Stripe page is still open, or checkout just began. */
export function orderHoldsCode(order: Order, now: Date) {
  if (orderHasMoney(order)) return true
  if (order.status === 'cancelled') return false
  const payments = order.payments ?? []
  if (
    payments.some(
      (payment) =>
        payment.status === 'open' && payment.expiresAt && new Date(payment.expiresAt) > now,
    )
  )
    return true
  return payments.length === 0 && now.getTime() - new Date(order.createdAt).getTime() < STARTING_MS
}

/** A bill holds its code once sent, and keeps it if money arrived. */
export const billHoldsCode = (bill: Bill) => bill.status === 'sent' || (bill.amountPaid ?? 0) > 0

/**
 * Orders and bills that hold the code now (for single-use codes). `exclude.billId` leaves out the
 * bill being edited; `exclude.customerId` leaves out that customer's own unpaid attempts, which
 * their next checkout closes (checkout.ts).
 */
export async function usedBy(
  payload: Payload,
  codeId: number,
  now: Date,
  exclude: { billId?: number; customerId?: number } = {},
  req?: PayloadRequest,
) {
  const [orders, bills] = await Promise.all([
    payload.find({
      collection: 'orders',
      where: { discountCode: { equals: codeId } },
      depth: 0,
      pagination: false,
      overrideAccess: true,
      req,
    }),
    payload.find({
      collection: 'bills',
      where: {
        and: [
          { discountCode: { equals: codeId } },
          ...(exclude.billId ? [{ id: { not_equals: exclude.billId } }] : []),
        ],
      },
      depth: 0,
      pagination: false,
      overrideAccess: true,
      req,
    }),
  ])
  return {
    orders: orders.docs.filter(
      (order) =>
        orderHoldsCode(order, now) &&
        !(
          exclude.customerId &&
          relationId(order.customer) === exclude.customerId &&
          !orderHasMoney(order)
        ),
    ),
    bills: bills.docs.filter(billHoldsCode),
  }
}

/**
 * Checks a code for a bill, or for the order page's preview. Checkout checks use itself
 * (checkout.ts), because the customer's own unpaid attempts do not count there.
 */
export async function checkDiscountCode(
  payload: Payload,
  value: unknown,
  now: Date,
  exclude: { billId?: number; customerId?: number } = {},
  req?: PayloadRequest,
): Promise<
  { ok: true; code: DiscountCode; terms: DiscountTerms } | { ok: false; problem: DiscountProblem }
> {
  const code = await findDiscountCode(payload, value, req)
  const problem = dateProblem(code, now)
  if (problem || !code) return { ok: false, problem: problem ?? 'invalid' }
  if (code.usage === 'single') {
    const holders = await usedBy(payload, code.id, now, exclude, req)
    if (holders.orders.length || holders.bills.length) return { ok: false, problem: 'used' }
  }
  return { ok: true, code, terms: termsOf(code) }
}

/** The admin's message for a code that cannot go on a bill. */
export function billProblemMessage(problem: DiscountProblem, code: string) {
  switch (problem) {
    case 'invalid':
      return `The discount code ${code} is switched off or no longer exists. Remove it or choose another.`
    case 'notStarted':
      return `The discount code ${code} is not valid yet. Remove it or change its start date.`
    case 'expired':
      return `The discount code ${code} has ended. Remove it or choose another.`
    case 'used':
      return `The discount code ${code} is single-use and already used. Remove it or choose another.`
  }
}

/** The status column in the admin: Off, Scheduled, Running, Ended or Used. */
export const discountCodeStatus: FieldHook<DiscountCode> = async ({ data, req }) => {
  // Only the admin sees it; checkout reads codes without a user and skips the queries.
  if (req.user?.collection !== 'users' || !data?.startsAt || !data.endsAt) return null
  if (data.active === false) return 'Off'
  const now = new Date()
  const window = discountWindow({ startsAt: data.startsAt, endsAt: data.endsAt }, now)
  if (data.usage === 'single' && typeof data.id === 'number') {
    const holders = await usedBy(req.payload, data.id, now, {}, req)
    if (holders.orders.length || holders.bills.length) return 'Used'
  }
  return window === 'notStarted' ? 'Scheduled' : window === 'ended' ? 'Ended' : 'Running'
}

/** Codes on orders or bills stay for the records; the admin switches them off instead. */
export const discountCodeBeforeDelete: CollectionBeforeDeleteHook = async ({ id, req }) => {
  if (req.context.shopSystem === true) return
  const where = { discountCode: { equals: id } }
  const [orders, bills] = await Promise.all([
    req.payload.count({ collection: 'orders', where, overrideAccess: true, req }),
    req.payload.count({ collection: 'bills', where, overrideAccess: true, req }),
  ])
  if (orders.totalDocs || bills.totalDocs)
    throw new APIError(
      'This code is linked to orders or bills. Switch off "Active" instead of deleting it.',
      400,
    )
}
