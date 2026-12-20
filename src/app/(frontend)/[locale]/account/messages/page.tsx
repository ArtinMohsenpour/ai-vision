import { redirect } from 'next/navigation'

import { accountLocale, accountMetadata, type AuthPageProps } from '@/components/account/auth-page'
import { PortalMessages } from '@/components/account/portal-messages'
import { PortalShell } from '@/components/account/portal-shell'
import { localizedPath } from '@/i18n/routing'
import { getCustomerSession } from '@/lib/customer-auth/session'

export const dynamic = 'force-dynamic'

export function generateMetadata({ params }: AuthPageProps) {
  return accountMetadata(params, 'messagesTitle')
}

export default async function AccountMessagesPage({ params }: AuthPageProps) {
  const locale = await accountLocale(params)
  const session = await getCustomerSession()
  if (!session) redirect(localizedPath(locale, '/login?next=%2Faccount%2Fmessages'))
  const { payload, user } = session
  // Read as the customer: access control returns only their own sent messages.
  const { docs } = await payload.find({
    collection: 'customer-messages',
    user,
    overrideAccess: false,
    sort: ['-sentAt', '-id'],
    limit: 100,
    depth: 0,
  })
  return (
    <PortalShell section="messages" user={user} locale={locale}>
      <PortalMessages messages={docs} />
    </PortalShell>
  )
}
