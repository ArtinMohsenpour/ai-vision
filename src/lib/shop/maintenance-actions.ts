'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { localizedPath, type Locale } from '@/i18n/routing'
import { allowAuthRequest } from '@/lib/customer-auth/rate-limit'
import { customerRequest } from '@/lib/customer-auth/request'
import { getCustomerSession } from '@/lib/customer-auth/session'
import { stripeCustomerFor } from './checkout'
import {
  changeOwnedMaintenance,
  endMaintenance,
  type MaintenanceReference,
  writeMaintenance,
  lockMaintenance,
  readMaintenance,
  retrieveMaintenance,
  maintenanceIsOpen,
  orderTarget,
} from './maintenance'
import { reserveMaintenance } from './maintenance-catalog'
import { beginMaintenance } from './maintenance-checkout'
import { projectMaintenanceOffers } from './project-maintenance-offers'
import { openMaintenancePortal } from './maintenance-portal'
import { stripeClient, stripeGateway } from './stripe'

export type MaintenanceResult = {
  error?: 'consent' | 'unavailable' | 'rateLimited' | 'cancellationChanged' | 'previousPlanActive'
}

export async function submitMaintenance(
  locale: Locale,
  id: number,
  operation: 'activate' | 'cancel' | 'portal' | 'subscribe' | 'withdraw',
  kind: MaintenanceReference['kind'] | 'catalog',
  _previous: MaintenanceResult,
  form: FormData,
): Promise<MaintenanceResult> {
  const unavailable = { error: 'unavailable' } as const
  if ((locale !== 'de' && locale !== 'en') || !Number.isInteger(id) || id < 1 || id > 2147483647)
    return unavailable
  if (kind !== 'order' && kind !== 'enrollment' && kind !== 'product' && kind !== 'catalog')
    return unavailable
  // A product starts on its order page only (product-actions.ts).
  if (kind === 'product' && operation !== 'cancel' && operation !== 'portal') return unavailable
  if (
    kind === 'catalog'
      ? operation !== 'subscribe'
      : !['activate', 'cancel', 'portal', 'withdraw'].includes(operation)
  )
    return unavailable
  const [origin, session] = await Promise.all([customerRequest(), getCustomerSession()])
  if (!origin || !session?.user.businessConfirmedAt) return unavailable
  if ((operation === 'activate' || operation === 'subscribe') && form.get('consent') !== 'yes')
    return { error: 'consent' }
  const { payload, user } = session
  if (!(await allowAuthRequest(payload, 'checkout', origin.requestHeaders, user.email)))
    return { error: 'rateLimited' }

  const stripe = stripeClient()
  const gateway = stripeGateway()
  if (!stripe || !gateway || !process.env.STRIPE_WEBHOOK_SECRET) return unavailable
  const detailPath =
    kind === 'order'
      ? `/account/orders/${id}`
      : kind === 'product'
        ? '/account/products'
        : '/account/payments'
  const path = localizedPath(locale, detailPath)
  let redirectTo: string | null
  try {
    let ref: MaintenanceReference
    if (kind === 'catalog') {
      const offer = await reserveMaintenance(
        payload,
        user.id,
        locale,
        id,
        Number(form.get('price')),
      )
      if (!offer) return unavailable
      ref = { kind: 'enrollment', id: offer }
    } else {
      ref = { kind, id }
    }

    redirectTo = await changeOwnedMaintenance(payload, ref, user.id, async (req, target) => {
      if (operation === 'withdraw') {
        if (ref.kind !== 'order' || target.billing?.status !== 'authorized') return null
        await writeMaintenance(req, ref, { ...target.billing, authorizedAt: null, status: null })
        return path
      }
      const start = operation === 'activate' || operation === 'subscribe'
      const requestedPlan = form.get('plan')
      if (
        start &&
        ref.kind === 'order' &&
        (requestedPlan === 'basic' || requestedPlan === 'plus')
      ) {
        if (target.offer || target.billing?.subscriptionId) return null
        const order = await payload.findByID({ collection: 'orders', id: ref.id, req, depth: 0 })
        const choices = await projectMaintenanceOffers(payload, order, req)
        const offer = choices.find((entry) => entry.plan === requestedPlan)
        if (!offer) return null
        target = orderTarget({
          ...order,
          maintenanceBilling: {
            ...order.maintenanceBilling,
            plan: offer.plan,
            monthlyNet: offer.net,
          },
        })
      }
      if (
        start
          ? !target.canStart || !target.offer || target.billing?.status === 'authorized'
          : !target.billing?.subscriptionId
      )
        return null
      if (start && target.offer?.total !== Number(form.get('price'))) return null
      if (start && target.replaces) {
        const previousRef = target.replaces
        await lockMaintenance(req, previousRef.id, previousRef.kind)
        const previous = await readMaintenance(req, previousRef)
        if (!previous?.billing?.subscriptionId || previous.customerId !== user.id)
          return unavailable.error
        const stripePrevious = await retrieveMaintenance(stripe, previous.billing.subscriptionId)
        if (!['canceled', 'incomplete_expired'].includes(stripePrevious.status))
          return 'previousPlanActive'
        const field = previousRef.kind === 'order' ? 'replacesProject' : 'replacesSubscription'
        const { docs: replacements } = await payload.find({
          collection: 'maintenance-enrollments',
          where: {
            [field]: { equals: previousRef.id },
            id: { not_equals: ref.id },
            customer: { equals: user.id },
          },
          depth: 0,
          pagination: false,
          req,
        })
        if (
          replacements.some(
            ({ maintenanceBilling }) =>
              maintenanceBilling?.status === 'checkout' ||
              maintenanceIsOpen(maintenanceBilling?.status),
          )
        )
          return unavailable.error
      }
      const customer = await stripeCustomerFor({ payload, stripe: gateway }, user, req)
      const returnUrl = `${origin.canonical}${path}`
      if (start) {
        const checkoutPath = localizedPath(target.locale, detailPath)
        return beginMaintenance(stripe, req, target, customer, `${origin.canonical}${checkoutPath}`)
      }
      if (operation === 'cancel') {
        const expectedEnd = form.get('ends')
        return typeof expectedEnd === 'string' &&
          (await endMaintenance(stripe, req, target, customer, expectedEnd))
          ? path
          : 'cancellationChanged'
      }
      return openMaintenancePortal(stripe, customer, returnUrl)
    })
  } catch (error) {
    payload.logger.error({ err: error, kind, id, operation }, 'Maintenance billing action failed')
    return unavailable
  }
  if (!redirectTo || redirectTo === 'unavailable') return unavailable
  if (redirectTo === 'previousPlanActive') return { error: redirectTo }
  if (redirectTo === 'cancellationChanged') return { error: redirectTo }
  revalidatePath(path)
  revalidatePath(localizedPath(locale, '/account/payments'))
  redirect(redirectTo)
}
