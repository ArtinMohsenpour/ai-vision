'use server'

import { getPayload } from 'payload'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { isSlug } from '@/fields/slug'
import { localizedPath, type Locale } from '@/i18n/routing'
import { allowAuthRequest } from '@/lib/customer-auth/rate-limit'
import { customerRequest } from '@/lib/customer-auth/request'
import { getCustomerSession } from '@/lib/customer-auth/session'
import { productOrderPath } from '@/lib/pages'
import config from '@/payload.config'
import { createCheckout } from './checkout'
import { discountProblemError } from './checkout-state'
import { checkDiscountCode } from './discount-codes'
import { changeProductPackage, orderProductSubscription } from './product-checkout'
import {
  orderError,
  trialCodeError,
  type ProductCodePreview,
  type ProductOrderState,
} from './product-order-state'
import { findProductPackage } from './product-packages'
import { stripeClient, stripeGateway } from './stripe'
import { checkTrialCode } from './trial-codes'

const PACKAGE_ID = /^[A-Za-z0-9_-]{1,40}$/
const text = (form: FormData, name: string, max = 40) => {
  const value = form.get(name)
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

/** "Continue" on the order page of a product: a subscription, or an order with a one-off price. */
export async function orderProduct(
  locale: Locale,
  slug: string,
  _state: ProductOrderState,
  form: FormData,
): Promise<ProductOrderState> {
  const packageId = text(form, 'package')
  if ((locale !== 'de' && locale !== 'en') || !isSlug(slug) || !PACKAGE_ID.test(packageId))
    return { error: 'offerChanged' }
  const code = text(form, 'code')
  const origin = await customerRequest()
  if (!origin) return { error: 'unavailable' }
  const session = await getCustomerSession()
  if (!session) {
    const next = productOrderPath(slug, { package: packageId, code })
    redirect(localizedPath(locale, `/login?next=${encodeURIComponent(next)}`))
  }
  const { payload, user } = session
  if (!user.businessConfirmedAt) return { error: 'unavailable' }
  if (!(await allowAuthRequest(payload, 'checkout', origin.requestHeaders, user.email)))
    return { error: 'rateLimited' }

  const context = { customer: user, locale, origin: origin.canonical }
  const termsAccepted = form.get('terms') === 'accepted'
  const gateway = stripeGateway()
  let url: string
  try {
    const found = await findProductPackage(payload, slug, packageId, locale)
    if (!found) return { error: 'offerChanged' }
    if (found.entry.billing === 'once') {
      const result = await createCheckout(
        { payload, stripe: gateway },
        { ...context, kind: 'new', slug, packageId, extraIds: [], termsAccepted, discountCode: code },
      )
      if ('error' in result) return { error: orderError(result.error) }
      url = result.url
    } else {
      const client = stripeClient()
      const result = await orderProductSubscription(
        // Without the webhook secret nobody would hear that a subscription started.
        { payload, stripe: client && gateway && process.env.STRIPE_WEBHOOK_SECRET ? { client, gateway } : null },
        {
          ...context,
          slug,
          packageId,
          price: Number(form.get('price')),
          trialMonths: Number(form.get('trial')),
          code,
          termsAccepted,
        },
      )
      if ('error' in result) return { error: result.error }
      url = result.url
    }
  } catch (error) {
    payload.logger.error({ err: error, slug }, 'A product could not be ordered')
    return { error: 'unavailable' }
  }
  redirect(url)
}

/** "Apply" next to the code field. Display only; rate-limited, because it tells whether a code exists. */
export async function previewProductCode(
  slug: string,
  packageId: string,
  value: string,
): Promise<ProductCodePreview> {
  const origin = await customerRequest()
  // Arguments of a server action are whatever the browser sends.
  if (!origin || typeof value !== 'string' || !isSlug(slug) || !PACKAGE_ID.test(packageId))
    return { ok: false, error: 'unavailable' }
  const payload = await getPayload({ config })
  const session = await getCustomerSession()
  if (!(await allowAuthRequest(payload, 'discount-code', origin.requestHeaders, session?.user.email)))
    return { ok: false, error: 'rateLimited' }
  const found = await findProductPackage(payload, slug, packageId, 'de')
  if (!found) return { ok: false, error: 'offerChanged' }
  const now = new Date()
  if (found.entry.billing === 'once') {
    const result = await checkDiscountCode(payload, value, now, { customerId: session?.user.id })
    return result.ok
      ? { ok: true, kind: 'discount', ...result.terms }
      : { ok: false, error: orderError(discountProblemError(result.problem)) }
  }
  const result = await checkTrialCode(payload, value, {
    product: found.product.id,
    customer: session?.user.id,
    now,
  })
  return result.ok
    ? { ok: true, kind: 'trial', code: result.code, months: result.months }
    : { ok: false, error: trialCodeError(result.problem) }
}

/** "Change package" in the customer account. */
export async function changePackage(
  locale: Locale,
  id: number,
  _state: ProductOrderState,
  form: FormData,
): Promise<ProductOrderState> {
  const packageId = text(form, 'package')
  if ((locale !== 'de' && locale !== 'en') || !PACKAGE_ID.test(packageId)) return { error: 'offerChanged' }
  if (!Number.isInteger(id) || id < 1 || id > 2_147_483_647) return { error: 'unavailable' }
  const [origin, session] = await Promise.all([customerRequest(), getCustomerSession()])
  const stripe = stripeClient()
  if (!origin || !session?.user.businessConfirmedAt || !stripe) return { error: 'unavailable' }
  const { payload, user } = session
  if (!(await allowAuthRequest(payload, 'checkout', origin.requestHeaders, user.email)))
    return { error: 'rateLimited' }
  const path = localizedPath(locale, '/account/products')
  try {
    const changed = await changeProductPackage(payload, stripe, {
      customer: user.id,
      id,
      packageId,
      price: Number(form.get(`price-${packageId}`)),
    })
    if (!changed) return { error: 'offerChanged' }
  } catch (error) {
    payload.logger.error({ err: error, id }, 'A product package could not be changed')
    return { error: 'unavailable' }
  }
  revalidatePath(path)
  redirect(`${path}?changed=${id}`)
}
