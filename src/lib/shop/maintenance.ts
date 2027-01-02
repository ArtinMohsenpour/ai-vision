import { sql } from '@payloadcms/db-postgres'
import { NotFound, type Payload, type PayloadRequest } from 'payload'
import type Stripe from 'stripe'

import { authDatabase, authTransaction } from '@/lib/customer-auth/transaction'
import type { MaintenanceEnrollment, Order, ProductSubscription } from '@/payload-types'
import { maintenanceCancellation } from './maintenance-calendar'
import { trialDays } from './trial'

export type Billing = NonNullable<Order['maintenanceBilling']>

export function maintenanceOffer(order: Order) {
  const { vatRate, hostingMonthly, maintenanceMonthly, maintenancePlan } = order.snapshot
  const selected = order.maintenanceBilling?.plan ?? maintenancePlan
  const plan = selected === 'basic' || selected === 'plus' ? selected : 'hosting'
  if (plan === 'hosting' && !hostingMonthly) return null
  const amount = order.maintenanceBilling?.monthlyNet ??
    (plan === 'hosting' ? 0 : (maintenanceMonthly ?? 0)) + (hostingMonthly ?? 0)
  const offer = standaloneOffer(amount, vatRate)
  return offer ? { plan, includesHosting: Boolean(hostingMonthly), ...offer } : null
}

export function projectBillingName(offer: NonNullable<ReturnType<typeof maintenanceOffer>>, locale: 'de' | 'en') {
  const de = locale === 'de'
  const hosting = de ? 'Hosting und Domain' : 'Hosting and domain'
  if (offer.plan === 'hosting') return hosting
  const maintenance = (de ? 'Wartung' : 'Maintenance') + (offer.plan === 'plus' ? ' Plus' : '')
  return offer.includesHosting ? `${maintenance} + ${hosting}` : maintenance
}

export function maintenanceCanStart(order: Order) {
  return ['delivered', 'completed'].includes(order.status) && order.paymentStatus === 'paid'
}

export function maintenanceIsOpen(status?: string | null) {
  return Boolean(
    status &&
    status !== 'canceled' &&
    status !== 'incomplete_expired' &&
    status !== 'expired' &&
    status !== 'checkout' &&
    status !== 'authorized' &&
    status !== 'needs_setup',
  )
}

const stripeId = (value: string | { id: string } | null | undefined) =>
  typeof value === 'string' ? value : value?.id

/**
 * What a Stripe subscription belongs to: a project's maintenance (order), assigned or chosen
 * maintenance (enrollment), or a product (src/collections/ProductSubscriptions.ts). All three share
 * the locks, checkout, webhook and recovery in these files.
 */
export type MaintenanceReference = { kind: 'order' | 'enrollment' | 'product'; id: number }
type MaintenanceOffer = { net: number; vatRate: 0 | 19; total: number }

export type MaintenanceTarget = {
  ref: MaintenanceReference
  customerId: number
  billing?: Billing | null
  name: string
  locale: 'de' | 'en'
  offer: MaintenanceOffer | null
  canStart: boolean
  replaces?: MaintenanceReference | null
  /** Products only: free days at the start; the month then runs from the day it ends. */
  product?: { trialDays: number; createdAt: string }
}

export function standaloneOffer(
  net?: number | null,
  vatRate?: number | null,
): MaintenanceOffer | null {
  if (!net || !Number.isSafeInteger(net) || net < 1 || (vatRate !== 0 && vatRate !== 19))
    return null
  return { net, vatRate, total: net + Math.round((net * vatRate) / 100) }
}

export function enrollmentCanStart(record: MaintenanceEnrollment) {
  const status = record.maintenanceBilling?.status
  return (
    record.offerStatus === 'sent' &&
    status !== 'canceled' &&
    !(record.source === 'self' && (status === 'expired' || status === 'incomplete_expired'))
  )
}

export function replacementReference(record: MaintenanceEnrollment): MaintenanceReference | null {
  const sub =
    typeof record.replacesSubscription === 'object'
      ? record.replacesSubscription?.id
      : record.replacesSubscription
  const project =
    typeof record.replacesProject === 'object' ? record.replacesProject?.id : record.replacesProject
  return sub ? { kind: 'enrollment', id: sub } : project ? { kind: 'order', id: project } : null
}

export function enrollmentTarget(record: MaintenanceEnrollment): MaintenanceTarget {
  const offer = standaloneOffer(record.monthlyNet, record.vatRate)
  return {
    ref: { kind: 'enrollment', id: record.id },
    customerId: typeof record.customer === 'object' ? record.customer.id : record.customer,
    billing: record.maintenanceBilling,
    name: record.title ?? 'Maintenance',
    locale: record.checkoutLocale ?? 'de',
    offer,
    canStart: offer !== null && enrollmentCanStart(record),
    replaces: replacementReference(record),
  }
}

export function orderTarget(order: Order): MaintenanceTarget {
  const offer = maintenanceOffer(order)
  const locale = order.locale ?? 'de'
  const name = offer ? projectBillingName(offer, locale) : (locale === 'de' ? 'Wartung' : 'Maintenance')
  return {
    ref: { kind: 'order', id: order.id },
    customerId: typeof order.customer === 'object' ? order.customer.id : order.customer,
    billing: order.maintenanceBilling,
    name: `${name} · ${order.number ?? order.id}`,
    locale,
    offer,
    canStart: maintenanceCanStart(order) && order.maintenanceBilling?.status !== 'canceled',
  }
}

export function productTarget(record: ProductSubscription): MaintenanceTarget {
  const offer = standaloneOffer(record.monthlyNet, record.vatRate)
  const status = record.maintenanceBilling?.status
  return {
    ref: { kind: 'product', id: record.id },
    customerId: typeof record.customer === 'object' ? record.customer.id : record.customer,
    billing: record.maintenanceBilling,
    name: `${record.title} · ${record.packageName}`,
    locale: record.checkoutLocale ?? 'de',
    offer,
    canStart: offer !== null && status !== 'canceled' && !maintenanceIsOpen(status),
    product: {
      trialDays: record.trialMonths ? trialDays(new Date(record.createdAt), record.trialMonths) : 0,
      createdAt: record.createdAt,
    },
  }
}

const METADATA_KEYS = {
  order: 'maintenanceOrder',
  enrollment: 'maintenanceEnrollment',
  product: 'productSubscription',
} as const
export const maintenanceMetadataKey = (kind: MaintenanceReference['kind']) => METADATA_KEYS[kind]

export async function lockMaintenance(
  req: PayloadRequest,
  id: number,
  kind: MaintenanceReference['kind'] = 'order',
) {
  const namespace = { order: 784521, enrollment: 784522, product: 784525 }[kind]
  await authDatabase(req).execute(
    sql`SELECT pg_advisory_xact_lock(${namespace}::integer, ${id}::integer)`,
  )
}

export async function readMaintenance(
  req: PayloadRequest,
  ref: MaintenanceReference,
): Promise<MaintenanceTarget | null> {
  const options = { id: ref.id, req, depth: 0 as const, overrideAccess: true }
  try {
    if (ref.kind === 'enrollment') {
      return enrollmentTarget(
        await req.payload.findByID({ collection: 'maintenance-enrollments', ...options }),
      )
    }
    if (ref.kind === 'product')
      return productTarget(
        await req.payload.findByID({ collection: 'product-subscriptions', ...options }),
      )
    return orderTarget(await req.payload.findByID({ collection: 'orders', ...options }))
  } catch (error) {
    if (error instanceof NotFound) return null
    throw error
  }
}

export async function writeMaintenance(
  req: PayloadRequest,
  ref: MaintenanceReference,
  data: Billing,
) {
  if (ref.kind !== 'order') {
    await req.payload.update({
      collection: ref.kind === 'product' ? 'product-subscriptions' : 'maintenance-enrollments',
      id: ref.id,
      data: { maintenanceBilling: data },
      req,
      overrideAccess: true,
      context: { maintenanceSystem: true },
    })
  } else {
    await req.payload.update({
      collection: 'orders',
      id: ref.id,
      data: { maintenanceBilling: data },
      req,
      overrideAccess: true,
      context: { shopSystem: true },
    })
  }
}

export function invoiceSubscription(invoice: Stripe.Invoice) {
  return stripeId(invoice.parent?.subscription_details?.subscription)
}

function iso(seconds?: number | null) {
  return seconds ? new Date(seconds * 1000).toISOString() : null
}

export function maintenanceProjection(
  subscription: Stripe.Subscription,
  stored: Billing,
  event?: Stripe.Event,
): Billing {
  const invoice =
    typeof subscription.latest_invoice === 'object' ? subscription.latest_invoice : null
  const renewal = subscription.items.data[0]?.current_period_end
  const priorInvoice =
    stored.invoiceUrl === invoice?.hosted_invoice_url ? stored.invoiceStatus : null
  const risk =
    priorInvoice && ['refunded', 'partially_refunded', 'disputed'].includes(priorInvoice)
      ? priorInvoice
      : null
  const eventInvoice = event?.data.object as Stripe.Invoice | undefined
  let invoiceStatus: string | null = risk ?? invoice?.status ?? null
  if (invoice?.status === 'open') {
    invoiceStatus =
      (event?.type === 'invoice.payment_failed' ||
        event?.type === 'invoice.payment_action_required') &&
      eventInvoice?.id === invoice.id
        ? 'failed'
        : priorInvoice === 'failed'
          ? 'failed'
          : 'processing'
  }
  return {
    ...stored,
    subscriptionId: subscription.id,
    status: subscription.status,
    renewsAt: iso(renewal),
    endsAt: iso(
      subscription.ended_at ??
        subscription.cancel_at ??
        (subscription.cancel_at_period_end ? renewal : null),
    ),
    invoiceStatus,
    invoiceUrl: invoice?.hosted_invoice_url ?? null,
  }
}

export const retrieveMaintenance = (stripe: Stripe, id: string) =>
  stripe.subscriptions.retrieve(id, { expand: ['latest_invoice'] })

export async function retrieveOwnedSubscription(
  stripe: Stripe,
  target: MaintenanceTarget,
  customer: string,
) {
  if (!target.billing?.subscriptionId) return null
  const subscription = await retrieveMaintenance(stripe, target.billing.subscriptionId)
  return stripeId(subscription.customer) === customer &&
    subscription.metadata[maintenanceMetadataKey(target.ref.kind)] === String(target.ref.id)
    ? subscription
    : null
}

/** When a cancellation made now takes effect: maintenance has a notice period, a product none. */
export function maintenanceEndDate(
  subscription: Stripe.Subscription,
  now = new Date(),
  kind: MaintenanceReference['kind'] = 'order',
) {
  if (!maintenanceIsOpen(subscription.status)) return null
  if (subscription.cancel_at) return iso(subscription.cancel_at)
  const renewal = subscription.items.data[0]?.current_period_end
  if (subscription.cancel_at_period_end) return iso(renewal)
  if (!renewal || renewal * 1000 <= now.getTime()) return null
  if (kind === 'product') return iso(renewal)
  return maintenanceCancellation(new Date(renewal * 1000), now).ends.toISOString()
}

export async function changeOwnedMaintenance<T>(
  payload: Payload,
  ref: MaintenanceReference,
  customerId: number,
  operation: (req: PayloadRequest, target: MaintenanceTarget) => Promise<T>,
) {
  return authTransaction(payload, async (req) => {
    await lockMaintenance(req, ref.id, ref.kind)
    const target = await readMaintenance(req, ref)
    return target?.customerId === customerId ? operation(req, target) : null
  })
}

export async function endMaintenance(
  stripe: Stripe,
  req: PayloadRequest,
  target: MaintenanceTarget,
  customer: string,
  expectedEnd: string,
  now = new Date(),
) {
  const stored = target.billing
  if (!stored?.subscriptionId) return false
  let subscription = await retrieveOwnedSubscription(stripe, target, customer)
  if (!subscription) return false
  const ends = maintenanceEndDate(subscription, now, target.ref.kind)
  if (!ends || ends !== expectedEnd) return false
  if (!subscription.cancel_at && !subscription.cancel_at_period_end) {
    subscription = await stripe.subscriptions.update(subscription.id, {
      cancel_at: Math.floor(Date.parse(ends) / 1000),
      proration_behavior: 'none',
      expand: ['latest_invoice'],
    })
  }
  await writeMaintenance(req, target.ref, maintenanceProjection(subscription, stored))
  return true
}
