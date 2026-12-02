import { redirect } from 'next/navigation'

import { accountLocale, accountMetadata, type AuthPageProps } from '@/components/account/auth-page'
import { PortalBills } from '@/components/account/portal-bills'
import { MaintenanceSection } from '@/components/account/maintenance-section'
import { PortalShell } from '@/components/account/portal-shell'
import { localizedPath } from '@/i18n/routing'
import { readShopSettings } from '@/lib/shop/config'
import { maintenanceNeedsSync, reconcileMaintenance } from '@/lib/shop/maintenance-reconcile'
import { reconcileCheckoutList } from '@/lib/shop/reconcile-checkout'
import { listMaintenanceInvoices } from '@/lib/shop/maintenance-invoices'
import { balanceIsOpen } from '@/lib/shop/order-visibility'
import { getCustomerSession } from '@/lib/customer-auth/session'
import { withAuthNext } from '@/lib/customer-auth/next-path'

export const dynamic = 'force-dynamic'

export function generateMetadata({ params }: AuthPageProps) {
  return accountMetadata(params, 'paymentsTitle')
}

export default async function AccountPaymentsPage({
  params,
  searchParams,
}: AuthPageProps & {
  searchParams: Promise<{ maintenance?: string; subscription?: string; offer?: string }>
}) {
  const locale = await accountLocale(params)
  const [session, query] = await Promise.all([getCustomerSession(), searchParams])
  if (!session) {
    const offer = typeof query.offer === 'string' && /^[1-9]\d{0,9}$/.test(query.offer)
    const destination = offer
      ? `/account/payments#maintenance-offer-${query.offer}`
      : '/account/payments'
    redirect(localizedPath(locale, withAuthNext('/login', destination)))
  }
  const { payload, user } = session
  const own = { user, overrideAccess: false, pagination: false, depth: 0 } as const
  const readBills = () => payload.find({ ...own, collection: 'bills', sort: ['-sentAt', '-id'] })
  const readOrders = () =>
    payload.find({
      ...own,
      collection: 'orders',
      where: {
        or: [
          { 'snapshot.maintenancePlan': { in: ['basic', 'plus'] } },
          { 'maintenanceBilling.plan': { in: ['basic', 'plus'] } },
        ],
      },
      sort: '-createdAt',
    })
  const readSubscriptions = () =>
    payload.find({ ...own, collection: 'maintenance-enrollments', sort: '-createdAt' })
  const readBalances = () =>
    payload.find({
      ...own,
      collection: 'orders',
      where: {
        balanceRequested: { equals: true },
        balanceDue: { greater_than: 0 },
        paymentStatus: { equals: 'deposit_paid' },
      },
      sort: '-balanceRequestedAt',
    })
  const [initialBills, initialOrders, initialSubscriptions, initialBalances, plans, settings] =
    await Promise.all([
      readBills(),
      readOrders(),
      readSubscriptions(),
      readBalances(),
      payload.find({
        collection: 'maintenance-plans',
        where: { availableOnline: { equals: true } },
        locale,
        sort: 'monthlyNet',
        pagination: false,
        depth: 0,
        overrideAccess: true,
      }),
      readShopSettings(payload),
    ])
  const reconcile = async (
    records: { id: number; maintenanceBilling?: Parameters<typeof maintenanceNeedsSync>[0] }[],
    kind: 'order' | 'enrollment',
  ) => {
    const pending = records
      .filter(({ maintenanceBilling }) => maintenanceNeedsSync(maintenanceBilling))
      .slice(0, 5)
    return (
      await Promise.all(
        pending.map(({ id }) => reconcileMaintenance(payload, { kind, id }, user.id)),
      )
    ).some(Boolean)
  }
  const [billsUpdated, balancesUpdated, ordersUpdated, subscriptionsUpdated] = await Promise.all([
    reconcileCheckoutList(payload, 'bill', initialBills.docs),
    reconcileCheckoutList(payload, 'order', initialBalances.docs),
    reconcile(initialOrders.docs, 'order'),
    reconcile(initialSubscriptions.docs, 'enrollment'),
  ])
  const [bills, balances, orders, subscriptions] = await Promise.all([
    billsUpdated ? readBills() : initialBills,
    balancesUpdated ? readBalances() : initialBalances,
    ordersUpdated || balancesUpdated ? readOrders() : initialOrders,
    subscriptionsUpdated ? readSubscriptions() : initialSubscriptions,
  ])
  const maintenanceOffers = subscriptions.docs.filter(
    ({ source, maintenanceBilling }) =>
      source === 'assigned' &&
      (!maintenanceBilling?.status ||
        ['checkout', 'expired', 'incomplete_expired'].includes(maintenanceBilling.status)),
  )
  const renewals = await listMaintenanceInvoices(payload, user.id, orders.docs, subscriptions.docs)
  return (
    <PortalShell section="payments" user={user} locale={locale}>
      <PortalBills
        bills={bills.docs}
        balances={balances.docs.filter(balanceIsOpen)}
        renewals={renewals}
        maintenanceOffers={maintenanceOffers}
        locale={locale}
        maintenance={
          <MaintenanceSection
            orders={orders.docs}
            subscriptions={subscriptions.docs}
            plans={plans.docs}
            vatRate={settings.vatRate}
            locale={locale}
            returning={query.maintenance === 'return' ? query.subscription : undefined}
          />
        }
      />
    </PortalShell>
  )
}
