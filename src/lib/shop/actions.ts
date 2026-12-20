'use server'

import { getPayload } from 'payload'
import { redirect } from 'next/navigation'

import { isSlug } from '@/fields/slug'
import { localizedPath, type Locale } from '@/i18n/routing'
import { allowAuthRequest } from '@/lib/customer-auth/rate-limit'
import { customerRequest } from '@/lib/customer-auth/request'
import { getCustomerSession } from '@/lib/customer-auth/session'
import { orderSelectionPath } from '@/lib/pages'
import config from '@/payload.config'
import { createBillCheckout } from './bill-checkout'
import { createCheckout, type CheckoutInput } from './checkout'
import { discountProblemError, type CheckoutState, type DiscountPreview } from './checkout-state'
import { normalizeDiscountCode } from './discount'
import { checkDiscountCode } from './discount-codes'
import { parseAnswers, parseExtraIds, parseMaintenancePlan } from './pricing'
import type { Answers, MaintenancePlan } from './types'
import { stripeGateway } from './stripe'

type Request =
  | {
      kind: 'new'
      slug: string
      extraIds: string[]
      maintenance: MaintenancePlan
      answers: Answers
      termsAccepted: boolean
      maintenanceAuthorized?: boolean
      authorizedMonthly?: number
      discountCode?: string
    }
  | { kind: 'balance'; orderId: number }
  | { kind: 'bill'; billId: number; termsAccepted: boolean }

async function checkout(
  locale: Locale,
  request: Request,
  loginPath: string,
): Promise<CheckoutState> {
  if (locale !== 'de' && locale !== 'en') return { error: 'unavailable' }
  const origin = await customerRequest()
  if (!origin) return { error: 'unavailable' }
  const session = await getCustomerSession()
  if (!session) redirect(localizedPath(locale, `/login?next=${encodeURIComponent(loginPath)}`))
  const payload = await getPayload({ config })
  if (!(await allowAuthRequest(payload, 'checkout', origin.requestHeaders, session.user.email)))
    return { error: 'rateLimited' }
  // Without Stripe, checkout still reports a changed offer before saying payment is unavailable.
  const stripe = stripeGateway()

  let url: string
  try {
    const context = { customer: session.user, locale, origin: origin.canonical }
    const result =
      request.kind === 'bill'
        ? await createBillCheckout(
            { payload, stripe },
            { ...context, billId: request.billId, termsAccepted: request.termsAccepted },
          )
        : await createCheckout({ payload, stripe }, { ...request, ...context } as CheckoutInput)
    if ('error' in result) return { error: result.error }
    url = result.url
  } catch (error) {
    payload.logger.error({ err: error, kind: request.kind }, 'Checkout could not be started')
    return { error: 'unavailable' }
  }
  redirect(url)
}

/** "Continue to payment" on the order page. Prices are read on the server only. */
export async function startCheckout(
  locale: Locale,
  slug: string,
  _state: CheckoutState,
  form: FormData,
): Promise<CheckoutState> {
  if (!isSlug(slug)) return { error: 'offerChanged' }
  const extraIds = parseExtraIds(form.get('extras'))
  const maintenance = parseMaintenancePlan(form.get('maintenance'))
  const answers = parseAnswers(form.get('answers'))
  const typedCode = form.get('discountCode')
  const discountCode = typeof typedCode === 'string' ? typedCode.trim().slice(0, 40) : ''
  return checkout(
    locale,
    {
      kind: 'new',
      slug,
      extraIds,
      maintenance,
      answers,
      termsAccepted: form.get('terms') === 'accepted',
      maintenanceAuthorized: form.get('maintenanceAuthorization') === 'yes',
      authorizedMonthly: Number(form.get('maintenanceAmount')),
      discountCode,
    },
    orderSelectionPath(slug, extraIds, maintenance, answers, normalizeDiscountCode(discountCode)),
  )
}

/**
 * "Apply" next to the discount code field on the order page. Shows the customer the terms so the
 * page can display the discount; checkout checks the code again and prices it on the server.
 * Rate-limited, because it tells whether a code exists.
 */
export async function previewDiscountCode(value: string): Promise<DiscountPreview> {
  const origin = await customerRequest()
  if (!origin) return { ok: false, error: 'unavailable' }
  const code = normalizeDiscountCode(value)
  if (!code) return { ok: false, error: 'discountInvalid' }
  const payload = await getPayload({ config })
  const session = await getCustomerSession()
  if (
    !(await allowAuthRequest(payload, 'discount-code', origin.requestHeaders, session?.user.email))
  )
    return { ok: false, error: 'rateLimited' }
  // The customer's own unpaid attempt does not count: their next checkout closes it.
  const result = await checkDiscountCode(payload, code, new Date(), {
    customerId: session?.user.id,
  })
  if (!result.ok) return { ok: false, error: discountProblemError(result.problem) }
  return { ok: true, ...result.terms }
}

/** "Pay remaining balance" on an order in the customer account. */
export async function payBalance(
  locale: Locale,
  orderId: number,
  _state: CheckoutState,
  _form: FormData,
): Promise<CheckoutState> {
  if (!Number.isSafeInteger(orderId) || orderId < 1) return { error: 'notFound' }
  return checkout(locale, { kind: 'balance', orderId }, `/account/orders/${orderId}`)
}

/** "Pay" on a payment request in the customer account. Amounts are read on the server only. */
export async function payBill(
  locale: Locale,
  billId: number,
  _state: CheckoutState,
  form: FormData,
): Promise<CheckoutState> {
  if (!Number.isSafeInteger(billId) || billId < 1) return { error: 'notFound' }
  return checkout(
    locale,
    { kind: 'bill', billId, termsAccepted: form.get('terms') === 'accepted' },
    `/account/payments/${billId}`,
  )
}
