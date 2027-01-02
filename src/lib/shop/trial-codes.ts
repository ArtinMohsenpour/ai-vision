import { sql } from '@payloadcms/db-postgres'
import {
  APIError,
  type CollectionBeforeDeleteHook,
  type FieldHook,
  type Payload,
  type PayloadRequest,
  type Where,
} from 'payload'

import { authDatabase } from '@/lib/customer-auth/transaction'
import type { TrialCode } from '@/payload-types'
import { discountWindow, normalizeDiscountCode } from './discount'
import { relationId } from './discount-codes'

/** Why a code cannot be used now. Unknown, switched off and for another product are "invalid". */
export type TrialCodeProblem = 'invalid' | 'notStarted' | 'expired' | 'used'

/** Serializes every use of one code until the transaction ends (discount codes use 784530). */
export async function lockTrialCode(req: PayloadRequest, id: number) {
  await authDatabase(req).execute(
    sql`SELECT pg_advisory_xact_lock(784531::integer, ${id}::integer)`,
  )
}

/** Somebody subscribed with the code, or has its payment page open. */
async function isUsed(payload: Payload, code: number, req?: PayloadRequest, customer?: number) {
  const where: Where = {
    and: [
      { trialCode: { equals: code } },
      {
        or: [
          { 'maintenanceBilling.subscriptionId': { exists: true } },
          { 'maintenanceBilling.status': { equals: 'checkout' } },
        ],
      },
      // The customer's own open attempt gives way to their next one.
      ...(customer ? [{ customer: { not_equals: customer } }] : []),
    ],
  }
  const { totalDocs } = await payload.count({
    collection: 'product-subscriptions',
    where,
    overrideAccess: true,
    req,
  })
  return totalDocs > 0
}

/** Checks what a customer typed for one product. Pass `req` with the code's lock at checkout. */
export async function checkTrialCode(
  payload: Payload,
  value: unknown,
  { product, customer, now }: { product: number; customer?: number; now: Date },
  req?: PayloadRequest,
): Promise<{ ok: true; id: number; code: string; months: number } | { ok: false; problem: TrialCodeProblem }> {
  const typed = normalizeDiscountCode(value)
  const find = async () =>
    (
      await payload.find({
        collection: 'trial-codes',
        where: { code: { equals: typed } },
        depth: 0,
        limit: 1,
        overrideAccess: true,
        req,
      })
    ).docs[0]
  let code = typed ? await find() : undefined
  if (code && req) {
    await lockTrialCode(req, code.id)
    code = await find()
  }
  const only = code && relationId(code.product)
  if (!code || code.active === false || (only && only !== product))
    return { ok: false, problem: 'invalid' }
  const window = discountWindow(code, now)
  if (window !== 'running')
    return { ok: false, problem: window === 'ended' ? 'expired' : 'notStarted' }
  if (code.usage === 'single' && (await isUsed(payload, code.id, req, customer)))
    return { ok: false, problem: 'used' }
  return { ok: true, id: code.id, code: code.code, months: code.months }
}

/** The status column in the admin: Off, Scheduled, Running, Ended or Used. */
export const trialCodeStatus: FieldHook<TrialCode> = async ({ data, req }) => {
  if (req.user?.collection !== 'users' || !data?.startsAt || !data.endsAt) return null
  if (data.active === false) return 'Off'
  if (data.usage === 'single' && typeof data.id === 'number' && (await isUsed(req.payload, data.id, req)))
    return 'Used'
  const window = discountWindow({ startsAt: data.startsAt, endsAt: data.endsAt }, new Date())
  return window === 'notStarted' ? 'Scheduled' : window === 'ended' ? 'Ended' : 'Running'
}

/** Codes on subscriptions stay for the records; the admin switches them off instead. */
export const trialCodeBeforeDelete: CollectionBeforeDeleteHook = async ({ id, req }) => {
  const { totalDocs } = await req.payload.count({
    collection: 'product-subscriptions',
    where: { trialCode: { equals: id } },
    overrideAccess: true,
    req,
  })
  if (totalDocs)
    throw new APIError(
      'This code is linked to subscriptions. Switch off "Active" instead of deleting it.',
      400,
    )
}
