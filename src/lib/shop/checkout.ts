import { sql } from '@payloadcms/db-postgres'
import type { Payload, PayloadRequest, RequiredDataFromCollectionSlug } from 'payload'

import { localizedPath } from '@/i18n/routing'
import { authDatabase, authTransaction } from '@/lib/customer-auth/transaction'
import { orderSelectionPath, productOrderPath } from '@/lib/pages'
import type { Customer, DiscountCode, Order } from '@/payload-types'
import { discountProblemError, type CheckoutError } from './checkout-state'
import { orderingConfig, readShopSettings, vatRateOf } from './config'
import type { DiscountTerms } from './discount'
import {
  dateProblem,
  relationId,
  findDiscountCode,
  lockDiscountCode,
  orderHasMoney,
  termsOf,
  usedBy,
} from './discount-codes'
import { chargeLabels } from './labels'
import { lockMaintenance } from './maintenance'
import { balancePayable, openCheckout } from './order-visibility'
import {
  chargeFor,
  hostingPrices,
  quoteMaintenance,
  quoteOrder,
  unansweredQuestions,
  vatFor,
} from './pricing'
import { findProductPackage } from './product-packages'
import type { StripeGateway } from './stripe'
import {
  OfferChangedError,
  type Answers,
  type Charge,
  type MaintenancePlan,
  type MaintenanceQuote,
  type OrderingConfig,
  type OrderQuote,
  type PaymentKind,
} from './types'

export type CheckoutInput = { customer: Customer; locale: 'de' | 'en'; origin: string } & (
  | {
      kind: 'new'
      slug: string
      /** Set for a product with a one-off price; `slug` is then the product's. */
      packageId?: string
      extraIds: string[]
      /** Defaults to "none". */
      maintenance?: MaintenancePlan
      /** Question ID → answer ID. Every active question needs one. */
      answers?: Answers
      termsAccepted: boolean
      maintenanceAuthorized?: boolean
      authorizedMonthly?: number
      /** As typed by the customer; checked and priced on the server. */
      discountCode?: string
    }
  | { kind: 'balance'; orderId: number }
)

export type CheckoutResult = { url: string } | { error: CheckoutError }

/** `stripe` is null when Stripe is not configured: offer problems are still reported first. */
export type CheckoutDeps = { payload: Payload; stripe: StripeGateway | null; now?: () => Date }
type ReadyDeps = CheckoutDeps & { stripe: StripeGateway }

/** How long a Checkout Session stays open. */
export const SESSION_SECONDS = 60 * 60
const system = { overrideAccess: true, context: { shopSystem: true } } as const

/** Only the fields chargeFor reads for a balance payment. */
function quoteFromSnapshot(order: Order): OrderQuote {
  const snapshot = order.snapshot
  return {
    lines: [],
    answers: [],
    vatRate: vatRateOf(String(snapshot.vatRate ?? 0)),
    subtotal: snapshot.subtotal ?? 0,
    discount: null,
    depositPercent: snapshot.depositPercent ?? 0,
    depositNet: snapshot.depositNet ?? 0,
    vat: snapshot.vat ?? 0,
    total: snapshot.total,
    deliveryDays: snapshot.deliveryDays ?? 0,
  }
}

/** The customer's Stripe customer ID, created in Stripe and stored on first payment. */
export async function stripeCustomerFor(
  deps: { payload: Payload; stripe: StripeGateway },
  customer: Customer,
  req?: PayloadRequest,
) {
  // The session user cannot read this admin-only field, so read it as the system.
  const stored = await deps.payload.findByID({
    collection: 'customers',
    req,
    id: customer.id,
    depth: 0,
    overrideAccess: true,
    select: { stripeCustomerId: true },
  })
  const existing = stored.stripeCustomerId || null
  const id = await deps.stripe.ensureCustomer({
    email: customer.email,
    name: `${customer.firstName} ${customer.lastName}`.trim(),
    customerId: customer.id,
    existing,
  })
  if (id !== existing)
    await deps.payload.update({
      collection: 'customers',
      req,
      id: customer.id,
      data: { stripeCustomerId: id },
      overrideAccess: true,
    })
  return id
}

async function openSession(
  deps: ReadyDeps,
  input: CheckoutInput,
  order: Order,
  kind: PaymentKind,
  charge: Pick<Charge, 'lines' | 'discount' | 'total'>,
  cancelPath: string,
  req?: PayloadRequest,
) {
  const now = deps.now?.() ?? new Date()
  const stripeCustomerId = await stripeCustomerFor(deps, input.customer, req)
  const attempt = order.payments?.length ?? 0
  const session = await deps.stripe.createCheckoutSession(
    {
      stripeCustomerId,
      lines: charge.lines,
      discount: charge.discount,
      saveForMaintenance: input.kind === 'new' && Boolean(order.maintenanceBilling?.authorizedAt),
      reference: { type: 'order', id: order.id },
      kind,
      locale: input.locale,
      successUrl: `${input.origin}${localizedPath(input.locale, `/account/orders/${order.id}`)}?checkout=return`,
      cancelUrl: `${input.origin}${localizedPath(input.locale, cancelPath)}`,
      expiresAt: Math.floor(now.getTime() / 1000) + SESSION_SECONDS,
    },
    `order-${order.id}-${kind}-${attempt}`,
  )
  await deps.payload.update({
    collection: 'orders',
    id: order.id,
    data: {
      payments: [
        ...(order.payments ?? []),
        {
          kind,
          status: 'open',
          amount: charge.total,
          refunded: 0,
          checkoutSessionId: session.id,
          checkoutUrl: session.url,
          expiresAt: new Date(session.expiresAt * 1000).toISOString(),
        },
      ],
    },
    req,
    ...system,
  })
  return { url: session.url }
}

/** What is being bought, at today's published prices: a service, or one package of a product. */
type Offer = {
  slug: string
  title: string
  reference: { serviceId: number; serviceSlug: string } | { productId: number }
  config: OrderingConfig
}

async function offerFor(
  payload: Payload,
  input: Extract<CheckoutInput, { kind: 'new' }>,
): Promise<Offer | null> {
  if (input.packageId !== undefined) {
    const found = await findProductPackage(payload, input.slug, input.packageId, input.locale)
    if (found?.entry.billing !== 'once') return null
    const { product, entry } = found
    return {
      slug: product.slug,
      title: product.title,
      reference: { productId: product.id },
      config: {
        mode: 'order',
        baseName: entry.name,
        basePrice: entry.price,
        baseDays: entry.days,
        depositPercent: null,
        questions: [],
        extras: [],
        maintenance: { basic: null, plus: null, plusHours: null },
      },
    }
  }
  // Fresh published prices, never the website cache.
  const { docs } = await payload.find({
    collection: 'services',
    where: { and: [{ slug: { equals: input.slug } }, { _status: { equals: 'published' } }] },
    draft: false,
    overrideAccess: false,
    locale: input.locale,
    fallbackLocale: 'de',
    depth: 0,
    limit: 1,
  })
  const service = docs[0]
  return service
    ? {
        slug: service.slug,
        title: service.title,
        reference: { serviceId: service.id, serviceSlug: service.slug },
        config: orderingConfig(service),
      }
    : null
}

async function startNewOrder(deps: CheckoutDeps, input: Extract<CheckoutInput, { kind: 'new' }>) {
  if (!input.termsAccepted) return { error: 'termsRequired' } as const
  const settings = await readShopSettings(deps.payload)
  if (!settings.orderingEnabled) return { error: 'orderingClosed' } as const

  const offer = await offerFor(deps.payload, input)
  if (!offer) return { error: 'offerChanged' } as const
  const now = deps.now?.() ?? new Date()

  // The code's dates now; whether a single-use code is still free is checked under a lock below.
  let code: DiscountCode | null = null
  let terms: DiscountTerms | null = null
  if (input.discountCode?.trim()) {
    code = await findDiscountCode(deps.payload, input.discountCode)
    const problem = dateProblem(code, now)
    if (problem || !code) return { error: discountProblemError(problem ?? 'invalid') }
    terms = termsOf(code)
  }

  let quote: OrderQuote
  let maintenance: MaintenanceQuote | null
  let hosting: ReturnType<typeof hostingPrices>
  let monthlyNet: number
  let basicOffer: number | null
  let plusOffer: number | null
  try {
    const { config } = offer
    const answers = input.answers ?? {}
    quote = quoteOrder(config, input.extraIds, settings.vatRate, answers, terms)
    // A question the customer has not seen (added after the page loaded) counts as a change too.
    if (unansweredQuestions(config, answers).length)
      throw new OfferChangedError('Order questions are unanswered')
    // A plan the service no longer offers counts as a changed offer, like a removed extra.
    maintenance = quoteMaintenance(config, input.extraIds, input.maintenance ?? 'none')
    hosting = hostingPrices(quote.answers)
    monthlyNet = (maintenance?.monthly ?? 0) + hosting.monthly
    basicOffer =
      config.maintenance.basic === null
        ? null
        : (quoteMaintenance(config, input.extraIds, 'basic')?.monthly ?? null)
    plusOffer =
      config.maintenance.plus === null
        ? null
        : (quoteMaintenance(config, input.extraIds, 'plus')?.monthly ?? null)
    if (
      input.maintenanceAuthorized &&
      (!monthlyNet || input.authorizedMonthly !== monthlyNet + vatFor(monthlyNet, settings.vatRate))
    )
      throw new OfferChangedError('The monthly price changed')
  } catch (error) {
    if (error instanceof OfferChangedError) return { error: 'offerChanged' } as const
    throw error
  }

  if (!deps.stripe) return { error: 'unavailable' } as const
  const ready = deps as ReadyDeps
  const data: RequiredDataFromCollectionSlug<'orders'> = {
    customer: input.customer.id,
    ...(code ? { discountCode: code.id } : {}),
    locale: input.locale,
    status: 'awaiting_payment',
    termsAcceptedAt: now.toISOString(),
    ...(input.maintenanceAuthorized
      ? {
          maintenanceBilling: {
            plan: maintenance?.plan ?? null,
            monthlyNet,
            authorizedAt: now.toISOString(),
            status: 'authorized',
          },
        }
      : {}),
    snapshot: {
      ...offer.reference,
      serviceTitle: offer.title,
      baseName: quote.lines[0].title,
      basePrice: quote.lines[0].net,
      baseDays: quote.lines[0].days,
      extras: quote.lines
        .filter((line) => line.kind === 'extra')
        .map((line) => ({
          extraId: line.id,
          title: line.title,
          price: line.net,
          days: line.days,
        })),
      subtotal: quote.subtotal,
      vatRate: quote.vatRate,
      vat: quote.vat,
      total: quote.total,
      depositPercent: quote.depositPercent,
      depositNet: quote.depositNet,
      discount: quote.discount
        ? {
            code: quote.discount.code,
            percent: quote.discount.percent,
            maxAmount: quote.discount.maxAmount,
            amount: quote.discount.amount,
          }
        : undefined,
      deliveryDays: quote.deliveryDays,
      // One-off prices are in this order's lines; recurring ones are billed after launch.
      answers: quote.answers.map((answer) => ({
        questionId: answer.questionId,
        question: answer.question,
        answerId: answer.answerId,
        answer: answer.label,
        price: answer.price,
        days: answer.days,
        recurringPrice: answer.recurring?.amount ?? null,
        recurringInterval: answer.recurring?.interval ?? null,
      })),
      // Saved for billing after launch; never part of this payment.
      hostingMonthly: hosting.monthly || null,
      hostingYearly: hosting.yearly || null,
      maintenanceBasicOffer: basicOffer,
      maintenancePlusOffer: plusOffer,
      maintenancePlan: maintenance?.plan ?? 'none',
      maintenanceMonthly: maintenance?.monthly ?? null,
      maintenancePlusHours: maintenance?.plusHours ?? null,
    },
  }
  return authTransaction(deps.payload, async (req): Promise<CheckoutResult> => {
    // One checkout at a time per customer, so a second click finds the first one's payment page.
    await lockCustomer(req, input.customer.id)
    const open = await sameOpenCheckout(deps.payload, data, now, req)
    if (open) return { url: open }
    const order =
      code?.usage === 'single'
        ? await createWithSingleUseCode(ready, input.customer.id, code, now, data, req)
        : await deps.payload.create({ collection: 'orders', data, req, ...system })
    if (!order) return { error: 'discountUsed' }
    return openNewOrder(ready, input, order, quote, maintenance, offer, req)
  })
}

/** Serializes what one customer starts; also taken by quote requests. */
export async function lockCustomer(req: PayloadRequest, customerId: number) {
  await authDatabase(req).execute(
    sql`SELECT pg_advisory_xact_lock(784524::integer, ${customerId}::integer)`,
  )
}

/** The same value for equal contents: key order, empty values and Payload's row IDs don't count. */
function fingerprint(value: unknown): string {
  const clean = (entry: unknown): unknown => {
    if (Array.isArray(entry)) return entry.length ? entry.map(clean) : undefined
    if (!entry || typeof entry !== 'object') return entry ?? undefined
    const fields = Object.entries(entry)
      .filter(([key]) => key !== 'id')
      .map(([key, field]) => [key, clean(field)] as const)
      .filter(([, field]) => field !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : 1))
    return fields.length ? Object.fromEntries(fields) : undefined
  }
  return JSON.stringify(clean(value)) ?? ''
}

/** The payment page of the customer's unpaid order with exactly this offer, while it stays open. */
async function sameOpenCheckout(
  payload: Payload,
  data: RequiredDataFromCollectionSlug<'orders'>,
  now: Date,
  req: PayloadRequest,
) {
  const { docs } = await payload.find({
    collection: 'orders',
    where: {
      customer: { equals: data.customer },
      status: { equals: 'awaiting_payment' },
      createdAt: { greater_than: new Date(now.getTime() - SESSION_SECONDS * 1000).toISOString() },
    },
    sort: '-id',
    limit: 20,
    depth: 0,
    overrideAccess: true,
    req,
  })
  const offer = (order: Pick<Order, 'locale' | 'snapshot' | 'maintenanceBilling'>) =>
    fingerprint([order.locale, order.snapshot, order.maintenanceBilling?.monthlyNet])
  const wanted = offer(data as Order)
  // Five minutes are left to pay; an almost expired page is replaced.
  const later = new Date(now.getTime() + 5 * 60_000)
  const order = docs.find((doc) => openCheckout(doc, later) && offer(doc) === wanted)
  return order && openCheckout(order, later)?.checkoutUrl
}

function openNewOrder(
  deps: ReadyDeps,
  input: Extract<CheckoutInput, { kind: 'new' }>,
  order: Order,
  quote: OrderQuote,
  maintenance: MaintenanceQuote | null,
  offer: Offer,
  req: PayloadRequest,
) {
  const kind: PaymentKind = quote.depositPercent ? 'deposit' : 'full'
  const charge = chargeFor(quote, kind, {
    orderNumber: order.number ?? `#${order.id}`,
    serviceTitle: offer.title,
    ...chargeLabels(input.locale, quote.vatRate),
  })
  const extras = quote.lines.flatMap((line) => (line.kind === 'extra' && line.id ? [line.id] : []))
  return openSession(
    deps,
    input,
    order,
    kind,
    charge,
    input.packageId
      ? productOrderPath(offer.slug, { package: input.packageId, code: quote.discount?.code })
      : orderSelectionPath(
          offer.slug,
          extras,
          maintenance?.plan ?? 'none',
          Object.fromEntries(quote.answers.map((answer) => [answer.questionId, answer.answerId])),
          quote.discount?.code ?? null,
        ),
    req,
  )
}

/**
 * Creates the order while holding the code's lock, so two checkouts never both take one code.
 * Another customer's order or a sent bill holding it means "used" (null). The customer's own
 * unpaid attempt (they came back from Stripe to change something) gives way: its payment page is
 * closed first, so only one of them can be paid.
 */
async function createWithSingleUseCode(
  deps: ReadyDeps,
  customerId: number,
  code: DiscountCode,
  now: Date,
  data: RequiredDataFromCollectionSlug<'orders'>,
  req: PayloadRequest,
): Promise<Order | null> {
  await lockDiscountCode(req, code.id)
  const holders = await usedBy(deps.payload, code.id, now, {}, req)
  const own = holders.orders.filter(
    (order) => relationId(order.customer) === customerId && !orderHasMoney(order),
  )
  if (holders.bills.length || holders.orders.length > own.length) return null
  for (const attempt of own)
    for (const payment of attempt.payments ?? [])
      if (payment.status === 'open' && payment.checkoutSessionId)
        await deps.stripe.expireCheckoutSession(payment.checkoutSessionId)
  return deps.payload.create({ collection: 'orders', data, req, ...system })
}

/**
 * Opens a Checkout Session for the order's balance, or returns the open one. Holds the order's lock
 * (the Stripe webhook takes the same one), so neither overwrites the other's payments and two
 * clicks open one payment page.
 */
async function startBalance(
  deps: CheckoutDeps,
  input: Extract<CheckoutInput, { kind: 'balance' }>,
): Promise<CheckoutResult> {
  return authTransaction(deps.payload, async (req) => {
    await lockMaintenance(req, input.orderId)
    return balanceOfLockedOrder(deps, input, req)
  })
}

async function balanceOfLockedOrder(
  deps: CheckoutDeps,
  input: Extract<CheckoutInput, { kind: 'balance' }>,
  req: PayloadRequest,
): Promise<CheckoutResult> {
  const order = await deps.payload.findByID({
    collection: 'orders',
    id: input.orderId,
    depth: 0,
    overrideAccess: true,
    disableErrors: true,
    req,
  })
  const owner = order && relationId(order.customer)
  if (!order || owner !== input.customer.id) return { error: 'notFound' }
  // The same rule as the Pay button: requested, something due, and no bank payment processing.
  if (!balancePayable(order) || !order.balanceDue) return { error: 'nothingDue' }

  const now = deps.now?.() ?? new Date()
  const live = (order.payments ?? []).filter(
    (payment) =>
      payment.kind === 'balance' &&
      payment.status === 'open' &&
      payment.checkoutSessionId &&
      payment.expiresAt &&
      new Date(payment.expiresAt) > now,
  )
  const reusable = live.find(
    (payment) => payment.amount === order.balanceDue && payment.checkoutUrl,
  )
  if (!deps.stripe)
    return reusable?.checkoutUrl ? { url: reusable.checkoutUrl } : { error: 'unavailable' }
  // A session for another amount (a bank transfer was recorded meanwhile) must not take money.
  const stale = live.filter((payment) => payment !== reusable)
  for (const payment of stale) await deps.stripe.expireCheckoutSession(payment.checkoutSessionId!)
  const payments = (order.payments ?? []).map((payment) =>
    stale.includes(payment) ? { ...payment, status: 'expired' as const } : payment,
  )
  if (reusable?.checkoutUrl) {
    if (stale.length)
      await deps.payload.update({
        collection: 'orders',
        id: order.id,
        data: { payments },
        req,
        ...system,
      })
    return { url: reusable.checkoutUrl }
  }

  const quote = quoteFromSnapshot(order)
  const charge = chargeFor(
    quote,
    'balance',
    {
      orderNumber: order.number ?? `#${order.id}`,
      serviceTitle: order.snapshot.serviceTitle ?? '',
      ...chargeLabels(input.locale, quote.vatRate),
    },
    order.balanceDue,
  )
  return openSession(
    deps as ReadyDeps,
    input,
    { ...order, payments },
    'balance',
    charge,
    `/account/orders/${order.id}`,
    req,
  )
}

/**
 * Creates the order (for a new purchase) and a Stripe Checkout Session at the current published
 * prices. The browser only supplies the service, extra IDs, the terms checkbox or an order ID.
 */
export async function createCheckout(
  deps: CheckoutDeps,
  input: CheckoutInput,
): Promise<CheckoutResult> {
  return input.kind === 'new' ? startNewOrder(deps, input) : startBalance(deps, input)
}
