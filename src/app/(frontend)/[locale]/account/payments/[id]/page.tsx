import { notFound, redirect } from 'next/navigation'

import { accountLocale, accountMetadata } from '@/components/account/auth-page'
import { PortalBill } from '@/components/account/portal-bill'
import { PortalShell } from '@/components/account/portal-shell'
import { localizedPath } from '@/i18n/routing'
import { reconcileCheckout } from '@/lib/shop/reconcile-checkout'
import { getCustomerSession } from '@/lib/customer-auth/session'
import { loadShopSettings } from '@/lib/website/load'

export const dynamic = 'force-dynamic'

type Props = {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ checkout?: string }>
}

export function generateMetadata({ params }: Props) {
  return accountMetadata(params, 'paymentsTitle')
}

export default async function AccountPaymentPage({ params, searchParams }: Props) {
  const locale = await accountLocale(params)
  const { id } = await params
  const billId = Number(id)
  if (!/^\d{1,10}$/.test(id) || !Number.isSafeInteger(billId)) notFound()
  const session = await getCustomerSession()
  if (!session)
    redirect(
      localizedPath(locale, `/login?next=${encodeURIComponent(`/account/payments/${billId}`)}`),
    )
  const { payload, user } = session
  // Read as the customer: access control returns only their own sent or cancelled bills.
  let bill = await payload
    .findByID({ collection: 'bills', id: billId, user, overrideAccess: false, depth: 0 })
    .catch(() => null)
  if (!bill) notFound()
  if (await reconcileCheckout(payload, 'bill', bill)) {
    bill = await payload.findByID({ collection: 'bills', id: billId, user, overrideAccess: false, depth: 0 })
  }
  const requestId =
    typeof bill.quoteRequest === 'object' ? bill.quoteRequest?.id : bill.quoteRequest
  const [request, settings, invoices] = await Promise.all([
    requestId
      ? payload
          .findByID({
            collection: 'quote-requests',
            id: requestId,
            user,
            overrideAccess: false,
            depth: 0,
            select: { number: true },
          })
          .catch(() => null)
      : null,
    loadShopSettings(locale),
    // Read as the customer: only their own invoices.
    payload
      .find({
        collection: 'invoices',
        where: { bill: { equals: bill.id } },
        user,
        overrideAccess: false,
        depth: 0,
        pagination: false,
        sort: 'issuedAt',
      })
      .then(({ docs }) => docs),
  ])
  const { checkout } = await searchParams
  return (
    <PortalShell section="payments" user={user} locale={locale}>
      <PortalBill
        bill={bill}
        request={request}
        settings={settings}
        locale={locale}
        returning={checkout === 'return'}
        invoices={invoices.map((invoice) => ({ id: invoice.id, number: invoice.number }))}
      />
    </PortalShell>
  )
}
