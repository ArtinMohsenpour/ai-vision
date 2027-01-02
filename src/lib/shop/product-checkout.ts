import type { Payload, PayloadRequest } from 'payload'
import Stripe from 'stripe'

import { localizedPath } from '@/i18n/routing'
import { authTransaction } from '@/lib/customer-auth/transaction'
import { productOrderPath } from '@/lib/pages'
import type { Customer, ProductSubscription } from '@/payload-types'
import { lockCustomer, stripeCustomerFor } from './checkout'
import { readShopSettings } from './config'
import {
  changeOwnedMaintenance,
  lockMaintenance,
  maintenanceIsOpen,
  maintenanceProjection,
  productTarget,
  retrieveOwnedSubscription,
  standaloneOffer,
  writeMaintenance,
} from './maintenance'
import { beginMaintenance, syncMaintenanceCheckout } from './maintenance-checkout'
import { trialCodeError, type ProductOrderError } from './product-order-state'
import { findProductPackage } from './product-packages'
import type { StripeGateway } from './stripe'
import { checkTrialCode } from './trial-codes'

const system = { overrideAccess: true, context: { maintenanceSystem: true } } as const

/** `stripe` is null without a key: problems with the offer are still reported first. */
export type ProductCheckoutDeps = {
  payload: Payload
  stripe: { client: Stripe; gateway: StripeGateway } | null
  now?: () => Date
}

export type ProductSubscriptionInput = {
  customer: Customer
  locale: 'de' | 'en'
  origin: string
  slug: string
  packageId: string
  /** What the page showed: the monthly total with VAT in cents, and the free months. */
  price: number
  trialMonths: number
  code?: string
  termsAccepted: boolean
}

/**
 * Starts a product subscription: saves what the customer agreed to and opens Stripe's checkout.
 * Prices and free months are read here; if the page showed anything else, the customer sees the
 * new terms first. One running subscription per customer and product.
 */
export async function orderProductSubscription(
  deps: ProductCheckoutDeps,
  input: ProductSubscriptionInput,
): Promise<{ url: string } | { error: ProductOrderError }> {
  const { payload, stripe } = deps
  const { customer, locale } = input
  if (!input.termsAccepted) return { error: 'termsRequired' }
  const settings = await readShopSettings(payload)
  if (!settings.orderingEnabled) return { error: 'orderingClosed' }
  const found = await findProductPackage(payload, input.slug, input.packageId, locale)
  if (found?.entry.billing !== 'monthly') return { error: 'offerChanged' }
  const { product, entry } = found
  const offer = standaloneOffer(entry.price, settings.vatRate)
  if (!offer || offer.total !== input.price) return { error: 'offerChanged' }
  const now = deps.now?.() ?? new Date()

  return authTransaction(payload, async (req) => {
    // One checkout at a time per customer, so a second click finds the first one's payment page.
    await lockCustomer(req, customer.id)
    const { docs: records } = await payload.find({
      collection: 'product-subscriptions',
      where: { customer: { equals: customer.id }, product: { equals: product.id } },
      sort: '-id',
      pagination: false,
      depth: 0,
      overrideAccess: true,
      req,
    })
    if (records.some(({ maintenanceBilling }) => maintenanceIsOpen(maintenanceBilling?.status)))
      return { error: 'alreadySubscribed' }

    // Free months are for a first subscription only, with or without a code.
    const returning = records.some(({ maintenanceBilling }) => maintenanceBilling?.subscriptionId)
    let trialMonths = returning ? 0 : (product.ordering?.trialMonths ?? 0)
    let trialCode: number | null = null
    if (input.code?.trim() && !returning) {
      const code = await checkTrialCode(
        payload,
        input.code,
        { product: product.id, customer: customer.id, now },
        req,
      )
      if (!code.ok) return { error: trialCodeError(code.problem) }
      trialMonths = Math.max(trialMonths, code.months)
      trialCode = code.id
    }
    if (trialMonths !== input.trialMonths) return { error: returning ? 'trialUsed' : 'offerChanged' }
    if (!stripe) return { error: 'unavailable' }

    const agreed = {
      packageId: entry.id,
      packageName: entry.name,
      monthlyNet: offer.net,
      vatRate: offer.vatRate,
      trialMonths,
      trialCode,
      checkoutLocale: locale,
    }
    const same = (record: ProductSubscription) =>
      Object.entries(agreed).every(
        ([key, value]) => (record[key as keyof typeof agreed] ?? null) === value,
      )
    const waiting = records.filter(({ maintenanceBilling }) => maintenanceBilling?.status === 'checkout')
    for (const record of waiting.filter((entry) => !same(entry)))
      if ((await closeCheckout(stripe.client, req, record)) === 'completed')
        return { error: 'alreadySubscribed' }

    const record =
      waiting.find(same) ??
      (await payload.create({
        collection: 'product-subscriptions',
        data: {
          ...agreed,
          customer: customer.id,
          product: product.id,
          title: product.title,
          needsSetup: product.ordering?.needsSetup === true,
          termsAcceptedAt: now.toISOString(),
        },
        req,
        ...system,
      }))
    await lockMaintenance(req, record.id, 'product')
    const stripeCustomer = await stripeCustomerFor(
      { payload, stripe: stripe.gateway },
      customer,
      req,
    )
    const address = (path: string) => `${input.origin}${localizedPath(locale, path)}`
    const url = await beginMaintenance(
      stripe.client,
      req,
      productTarget(record),
      stripeCustomer,
      address('/account/products'),
      address(productOrderPath(product.slug, { package: entry.id, code: input.code })),
    )
    return url ? { url } : { error: 'unavailable' }
  })
}

/** Closes the payment page of an earlier choice, unless the customer has just finished it. */
async function closeCheckout(stripe: Stripe, req: PayloadRequest, record: ProductSubscription) {
  await lockMaintenance(req, record.id, 'product')
  const target = productTarget(record)
  const sessionId = target.billing?.sessionId
  if (!sessionId) return 'closed'
  let session = await stripe.checkout.sessions.retrieve(sessionId)
  if (session.status === 'open') session = await stripe.checkout.sessions.expire(sessionId)
  if (session.status === 'complete') {
    await syncMaintenanceCheckout(stripe, req, target, session)
    return 'completed'
  }
  await writeMaintenance(req, target.ref, { ...target.billing, status: 'expired' })
  return 'closed'
}

/**
 * Moves a running subscription to another monthly package of the same product. It works at once;
 * Stripe settles the difference for the rest of the month with the next invoice, and during free
 * months there is nothing to settle.
 */
export async function changeProductPackage(
  payload: Payload,
  stripe: Stripe,
  input: { customer: number; id: number; packageId: string; price: number },
): Promise<boolean> {
  const ref = { kind: 'product', id: input.id } as const
  const changed = await changeOwnedMaintenance(payload, ref, input.customer, async (req, target) => {
    const record = await payload.findByID({
      collection: 'product-subscriptions',
      id: input.id,
      depth: 1,
      req,
      overrideAccess: true,
    })
    const billing = target.billing
    if (!billing || billing.endsAt || !['active', 'trialing'].includes(billing.status ?? ''))
      return false
    const product = typeof record.product === 'object' ? record.product : null
    const found =
      product && (await findProductPackage(payload, product.slug, input.packageId, target.locale))
    const offer = found && standaloneOffer(found.entry.price, record.vatRate)
    if (found?.entry.billing !== 'monthly' || offer?.total !== input.price) return false
    if (found.entry.id === record.packageId && offer.net === record.monthlyNet) return true

    const { stripeCustomerId } = await payload.findByID({
      collection: 'customers',
      id: input.customer,
      depth: 0,
      req,
      overrideAccess: true,
      select: { stripeCustomerId: true },
    })
    const subscription =
      stripeCustomerId && (await retrieveOwnedSubscription(stripe, target, stripeCustomerId))
    const item = subscription && subscription.items.data[0]
    if (!item) return false
    const price = await stripe.prices.create({
      currency: 'eur',
      unit_amount: offer.net,
      recurring: { interval: 'month' },
      product_data: { name: `${record.title} · ${found.entry.name}` },
    })
    const updated = await stripe.subscriptions.update(subscription.id, {
      items: [{ id: item.id, price: price.id }],
      proration_behavior: 'create_prorations',
      expand: ['latest_invoice'],
    })
    await payload.update({
      collection: 'product-subscriptions',
      id: record.id,
      data: {
        packageId: found.entry.id,
        packageName: found.entry.name,
        monthlyNet: offer.net,
        maintenanceBilling: maintenanceProjection(updated, billing),
      },
      req,
      ...system,
    })
    return true
  })
  return changed === true
}
