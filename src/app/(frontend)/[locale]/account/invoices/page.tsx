import { redirect } from 'next/navigation'

import { accountLocale, accountMetadata, type AuthPageProps } from '@/components/account/auth-page'
import { PortalInvoices } from '@/components/account/portal-invoices'
import { PortalShell } from '@/components/account/portal-shell'
import { localizedPath } from '@/i18n/routing'
import { getCustomerSession } from '@/lib/customer-auth/session'
import { withAuthNext } from '@/lib/customer-auth/next-path'

export const dynamic = 'force-dynamic'

export function generateMetadata({ params }: AuthPageProps) {
  return accountMetadata(params, 'invoicesTitle')
}

export default async function AccountInvoicesPage({ params }: AuthPageProps) {
  const locale = await accountLocale(params)
  const session = await getCustomerSession()
  if (!session) redirect(localizedPath(locale, withAuthNext('/login', '/account/invoices')))
  const { payload, user } = session
  // Read as the customer: access control returns only their own invoices.
  const { docs } = await payload.find({
    collection: 'invoices',
    user,
    overrideAccess: false,
    depth: 0,
    pagination: false,
    sort: ['-issuedAt', '-id'],
  })
  return (
    <PortalShell section="invoices" user={user} locale={locale}>
      <PortalInvoices invoices={docs} locale={locale} />
    </PortalShell>
  )
}
