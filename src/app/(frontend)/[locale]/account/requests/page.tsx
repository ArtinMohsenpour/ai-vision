import { redirect } from 'next/navigation'

import { accountLocale, accountMetadata, type AuthPageProps } from '@/components/account/auth-page'
import { PortalRequests } from '@/components/account/portal-requests'
import { PortalShell } from '@/components/account/portal-shell'
import { localizedPath } from '@/i18n/routing'
import { getCustomerSession } from '@/lib/customer-auth/session'

export const dynamic = 'force-dynamic'

export function generateMetadata({ params }: AuthPageProps) {
  return accountMetadata(params, 'requestsTitle')
}

export default async function AccountRequestsPage({ params }: AuthPageProps) {
  const locale = await accountLocale(params)
  const session = await getCustomerSession()
  if (!session) redirect(localizedPath(locale, '/login?next=%2Faccount%2Frequests'))
  const { payload, user } = session
  const { docs } = await payload.find({
    collection: 'quote-requests',
    user,
    overrideAccess: false,
    sort: '-createdAt',
    limit: 50,
    depth: 0,
  })
  return (
    <PortalShell section="requests" user={user} locale={locale}>
      <PortalRequests requests={docs} />
    </PortalShell>
  )
}
