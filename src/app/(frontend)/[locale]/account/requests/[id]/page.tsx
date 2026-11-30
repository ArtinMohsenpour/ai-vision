import { notFound, redirect } from 'next/navigation'

import { accountLocale, accountMetadata } from '@/components/account/auth-page'
import { PortalRequest } from '@/components/account/portal-request'
import { PortalShell } from '@/components/account/portal-shell'
import { localizedPath } from '@/i18n/routing'
import { getCustomerSession } from '@/lib/customer-auth/session'

export const dynamic = 'force-dynamic'

type Props = {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ sent?: string }>
}

export function generateMetadata({ params }: Props) {
  return accountMetadata(params, 'requestsTitle')
}

export default async function AccountRequestPage({ params, searchParams }: Props) {
  const locale = await accountLocale(params)
  const { id } = await params
  const requestId = Number(id)
  if (!/^\d{1,10}$/.test(id) || !Number.isSafeInteger(requestId)) notFound()
  const session = await getCustomerSession()
  if (!session)
    redirect(
      localizedPath(locale, `/login?next=${encodeURIComponent(`/account/requests/${requestId}`)}`),
    )
  const { payload, user } = session
  // Read as the customer: access control returns only their own requests.
  const request = await payload
    .findByID({
      collection: 'quote-requests',
      id: requestId,
      user,
      overrideAccess: false,
      depth: 0,
      joins: false,
    })
    .catch(() => null)
  if (!request) notFound()
  const { docs: bills } = await payload.find({
    collection: 'bills',
    where: { quoteRequest: { equals: requestId } },
    user,
    overrideAccess: false,
    sort: ['-sentAt', '-id'],
    pagination: false,
    limit: 0,
    depth: 0,
  })
  const { sent } = await searchParams
  return (
    <PortalShell section="requests" user={user} locale={locale}>
      <PortalRequest request={request} bills={bills} locale={locale} sent={sent === '1'} />
    </PortalShell>
  )
}
