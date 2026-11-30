import { redirect } from 'next/navigation'

import { accountLocale, accountMetadata, type AuthPageProps } from '@/components/account/auth-page'
import { PortalBills } from '@/components/account/portal-bills'
import { PortalShell } from '@/components/account/portal-shell'
import { localizedPath } from '@/i18n/routing'
import { getCustomerSession } from '@/lib/customer-auth/session'

export const dynamic = 'force-dynamic'

export function generateMetadata({ params }: AuthPageProps) {
  return accountMetadata(params, 'paymentsTitle')
}

export default async function AccountPaymentsPage({ params }: AuthPageProps) {
  const locale = await accountLocale(params)
  const session = await getCustomerSession()
  if (!session) redirect(localizedPath(locale, '/login?next=%2Faccount%2Fpayments'))
  const { payload, user } = session
  // Read as the customer: access control returns only their own sent or cancelled bills.
  const { docs } = await payload.find({
    collection: 'bills',
    user,
    overrideAccess: false,
    sort: ['-sentAt', '-id'],
    limit: 0,
    pagination: false,
    depth: 0,
  })
  return (
    <PortalShell section="payments" user={user} locale={locale}>
      <PortalBills bills={docs} locale={locale} />
    </PortalShell>
  )
}
