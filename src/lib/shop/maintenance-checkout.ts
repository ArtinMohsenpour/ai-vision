import { createHash } from 'node:crypto'
import type { PayloadRequest } from 'payload'
import type Stripe from 'stripe'

import {
  maintenanceIsOpen,
  maintenanceMetadataKey,
  type MaintenanceTarget,
  maintenanceProjection,
  retrieveMaintenance,
  writeMaintenance,
} from './maintenance'

export async function germanVatRate(stripe: Stripe) {
  const match = (rate: Stripe.TaxRate) =>
    rate.country === 'DE' && rate.tax_type === 'vat' && rate.percentage === 19 && !rate.inclusive

  for await (const rate of stripe.taxRates.list({ active: true, inclusive: false })) {
    if (match(rate)) return rate.id
  }
  const created = await stripe.taxRates.create(
    { display_name: 'VAT', tax_type: 'vat', country: 'DE', percentage: 19, inclusive: false },
    { idempotencyKey: 'rheino-maintenance-de-vat-19-v1' },
  )
  return created.id
}

export async function beginMaintenance(
  stripe: Stripe,
  req: PayloadRequest,
  target: MaintenanceTarget,
  customer: string,
  returnUrl: string,
  /** Where Stripe's back link leads; the return page by default. */
  cancelUrl = returnUrl,
) {
  const { offer, ref, product } = target
  if (!offer || !target.canStart) return null
  const stored = target.billing ?? {}
  const successUrl = `${returnUrl}?maintenance=return${ref.kind === 'order' ? '' : `&subscription=${ref.id}`}`
  if (stored.subscriptionId) {
    const current = await retrieveMaintenance(stripe, stored.subscriptionId)
    if (maintenanceIsOpen(current.status)) return null
  } else if (stored.sessionId) {
    const existing = await stripe.checkout.sessions.retrieve(stored.sessionId)
    if (existing.status === 'open' && existing.url) return existing.url
    if (existing.status === 'complete') {
      await syncMaintenanceCheckout(stripe, req, target, existing)
      return successUrl
    }
  }

  const attempt = createHash('sha256')
    .update(
      `${ref.kind === 'order' ? '' : `${ref.kind}:`}${ref.id}:${stored.sessionId ?? 'first'}${product ? `:${product.createdAt}` : ''}`,
    )
    .digest('hex')
    .slice(0, 24)
  const metadata = {
    [maintenanceMetadataKey(ref.kind)]: String(ref.id),
    maintenanceAttempt: attempt,
  }
  const taxRate = offer.vatRate ? await germanVatRate(stripe) : null
  const session = await stripe.checkout.sessions.create(
    {
      mode: 'subscription',
      customer,
      customer_update: { name: 'auto', address: 'auto' },
      billing_address_collection: 'required',
      tax_id_collection: { enabled: true },
      adaptive_pricing: { enabled: false },
      payment_method_collection: 'always',
      integration_identifier: 'rheino-maintenance-ylzsqmea',
      locale: target.locale,
      client_reference_id:
        ref.kind === 'order'
          ? `maintenance-${ref.id}`
          : ref.kind === 'product'
            ? `product-subscription-${ref.id}`
            : `maintenance-enrollment-${ref.id}`,
      metadata,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'eur',
            product_data: { name: target.name },
            recurring: { interval: 'month' },
            unit_amount: offer.net,
          },
        },
      ],
      subscription_data: {
        metadata,
        // Maintenance is billed on the first of the month; a product from the day it is paid for.
        ...(product
          ? product.trialDays
            ? { trial_period_days: product.trialDays }
            : {}
          : {
              billing_cycle_anchor_config: { day_of_month: 1, hour: 0, minute: 0, second: 0 },
              proration_behavior: 'create_prorations' as const,
            }),
        ...(taxRate ? { default_tax_rates: [taxRate] } : {}),
      },
      success_url: successUrl,
      cancel_url: cancelUrl,
    },
    { idempotencyKey: `rheino-maintenance-${attempt}` },
  )
  if (!session.url) return null
  await writeMaintenance(req, target.ref, {
    ...stored,
    authorizedAt: null,
    sessionId: session.id,
    attempt,
    consentedAt: new Date().toISOString(),
    status: 'checkout',
    subscriptionId: null,
    renewsAt: null,
    endsAt: null,
    invoiceStatus: null,
    invoiceUrl: null,
  })
  return session.url
}

export async function syncMaintenanceCheckout(
  stripe: Stripe,
  req: PayloadRequest,
  target: MaintenanceTarget,
  session: Stripe.Checkout.Session,
) {
  const stored = target.billing
  if (!stored || session.id !== stored.sessionId) return false
  if (session.status === 'expired' && !stored.subscriptionId) {
    await writeMaintenance(req, target.ref, { ...stored, status: 'expired' })
    return true
  }
  const subscriptionId =
    typeof session.subscription === 'string' ? session.subscription : session.subscription?.id
  if (!subscriptionId) return false
  const subscription = await retrieveMaintenance(stripe, subscriptionId)
  await writeMaintenance(req, target.ref, maintenanceProjection(subscription, stored))
  return true
}
