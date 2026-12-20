import { notFound, redirect } from 'next/navigation'

import { accountLocale, accountMetadata } from '@/components/account/auth-page'
import { PortalOrder } from '@/components/account/portal-order'
import { ProjectMaintenance } from '@/components/account/project-maintenance'
import { PortalShell } from '@/components/account/portal-shell'
import { localizedPath } from '@/i18n/routing'
import { startAuthorizedProjectMaintenance } from '@/lib/shop/automatic-project-maintenance'
import { maintenanceCanStart } from '@/lib/shop/maintenance'
import { maintenanceNeedsSync, reconcileMaintenance } from '@/lib/shop/maintenance-reconcile'
import { reconcileCheckout } from '@/lib/shop/reconcile-checkout'
import { getCustomerSession } from '@/lib/customer-auth/session'

export const dynamic = 'force-dynamic'

type Props = {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ checkout?: string; maintenance?: string }>
}

export function generateMetadata({ params }: Props) {
  return accountMetadata(params, 'ordersTitle')
}

export default async function AccountOrderPage({ params, searchParams }: Props) {
  const locale = await accountLocale(params)
  const { id } = await params
  const orderId = Number(id)
  if (!/^\d{1,10}$/.test(id) || !Number.isSafeInteger(orderId)) notFound()
  const session = await getCustomerSession()
  if (!session)
    redirect(
      localizedPath(locale, `/login?next=${encodeURIComponent(`/account/orders/${orderId}`)}`),
    )
  const { payload, user } = session
  // Read as the customer: access control returns only their own orders.
  let order = await payload
    .findByID({ collection: 'orders', id: orderId, user, overrideAccess: false, depth: 0 })
    .catch(() => null)
  if (!order) notFound()
  if (await reconcileCheckout(payload, 'order', order)) {
    order = await payload.findByID({ collection: 'orders', id: orderId, user, overrideAccess: false, depth: 0 })
  }
  if (order.maintenanceBilling?.status === 'authorized' && maintenanceCanStart(order)) {
    const started = await startAuthorizedProjectMaintenance(payload, order.id).catch((error: unknown) => {
      payload.logger.warn({ err: error, orderId }, 'Automatic maintenance is awaiting recovery')
      return false
    })
    if (started) order = await payload.findByID({ collection: 'orders', id: orderId, user, overrideAccess: false, depth: 0 })
  }
  if (maintenanceNeedsSync(order.maintenanceBilling) &&
      await reconcileMaintenance(payload, { kind: 'order', id: orderId }, user.id)) {
    order = await payload.findByID({ collection: 'orders', id: orderId, user, overrideAccess: false, depth: 0 })
  }
  const { checkout, maintenance } = await searchParams
  // Read as the customer: only their own invoices.
  const { docs: invoices } = await payload.find({
    collection: 'invoices',
    where: { order: { equals: order.id } },
    user,
    overrideAccess: false,
    depth: 0,
    pagination: false,
  })
  const invoicesByPayment = Object.fromEntries(
    invoices.map((invoice) => [invoice.paymentKey, { id: invoice.id, number: invoice.number }]),
  )
  return (
    <PortalShell section="orders" user={user} locale={locale}>
      <PortalOrder order={order} locale={locale} returning={checkout === 'return'} invoices={invoicesByPayment} projectMaintenance={<ProjectMaintenance payload={payload} order={order} locale={locale} returning={maintenance === 'return'} />} />
    </PortalShell>
  )
}
