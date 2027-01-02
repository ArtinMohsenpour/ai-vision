import { redirect } from 'next/navigation'

import { accountLocale, accountMetadata, type AuthPageProps } from '@/components/account/auth-page'
import { PortalProducts } from '@/components/account/portal-products'
import { PortalShell } from '@/components/account/portal-shell'
import { localizedPath } from '@/i18n/routing'
import { getCustomerSession } from '@/lib/customer-auth/session'
import { maintenanceNeedsSync, reconcileMaintenance } from '@/lib/shop/maintenance-reconcile'
import { loadProducts } from '@/lib/website/load'

export const dynamic = 'force-dynamic'

export function generateMetadata({ params }: AuthPageProps) {
  return accountMetadata(params, 'products')
}

export default async function AccountProductsPage({
  params,
  searchParams,
}: AuthPageProps & {
  searchParams: Promise<{ maintenance?: string; subscription?: string; changed?: string }>
}) {
  const locale = await accountLocale(params)
  const [session, query] = await Promise.all([getCustomerSession(), searchParams])
  if (!session) redirect(localizedPath(locale, '/login?next=%2Faccount%2Fproducts'))
  const { payload, user } = session
  const read = () =>
    payload.find({
      collection: 'product-subscriptions',
      user,
      overrideAccess: false,
      pagination: false,
      depth: 0,
      sort: '-createdAt',
    })
  let { docs } = await read()
  // A webhook may be late: ask Stripe about what should have moved on by now.
  const stale = docs
    .filter(({ maintenanceBilling }) => maintenanceNeedsSync(maintenanceBilling))
    .slice(0, 5)
  const synced = await Promise.all(
    stale.map(({ id }) => reconcileMaintenance(payload, { kind: 'product', id }, user.id)),
  )
  if (synced.some(Boolean)) docs = (await read()).docs
  return (
    <PortalShell section="products" user={user} locale={locale}>
      <PortalProducts
        subscriptions={docs}
        products={await loadProducts(locale)}
        locale={locale}
        returning={query.maintenance === 'return' ? query.subscription : undefined}
        changed={query.changed}
      />
    </PortalShell>
  )
}
