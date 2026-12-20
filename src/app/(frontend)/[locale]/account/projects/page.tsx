import { getTranslations } from 'next-intl/server'
import { redirect } from 'next/navigation'

import { accountLocale, accountMetadata, type AuthPageProps } from '@/components/account/auth-page'
import { PaymentBadge, tones } from '@/components/account/order-status'
import { PortalShell } from '@/components/account/portal-shell'
import { ProjectMaintenance } from '@/components/account/project-maintenance'
import { Link } from '@/i18n/navigation'
import { localizedPath } from '@/i18n/routing'
import { getCustomerSession } from '@/lib/customer-auth/session'
import { startAuthorizedProjectMaintenance } from '@/lib/shop/automatic-project-maintenance'
import { maintenanceCanStart } from '@/lib/shop/maintenance'
import { reconcileCheckoutList } from '@/lib/shop/reconcile-checkout'

export const dynamic = 'force-dynamic'

export function generateMetadata({ params }: AuthPageProps) {
  return accountMetadata(params, 'projects')
}

export default async function AccountProjectsPage({ params }: AuthPageProps) {
  const locale = await accountLocale(params)
  const session = await getCustomerSession()
  if (!session) redirect(localizedPath(locale, '/login?next=%2Faccount%2Fprojects'))
  const { payload, user } = session
  const read = () =>
    payload.find({
      collection: 'orders',
      user,
      overrideAccess: false,
      depth: 0,
      sort: '-createdAt',
      limit: 50,
    })
  const [initialOrders, { docs: quoteProjects }, t, quoteText] = await Promise.all([
    read(),
    payload.find({
      collection: 'quote-requests',
      user,
      overrideAccess: false,
      depth: 0,
      joins: false,
      pagination: false,
      where: { projectStatus: { not_equals: 'quote_only' } },
      sort: '-createdAt',
      select: { number: true, serviceTitle: true, projectName: true, projectStatus: true },
    }),
    getTranslations('CustomerPortal'),
    getTranslations('QuoteRequests'),
  ])
  let orders = initialOrders.docs
  if (await reconcileCheckoutList(payload, 'order', orders)) orders = (await read()).docs
  const authorized = orders.filter(
    (order) => order.maintenanceBilling?.status === 'authorized' && maintenanceCanStart(order),
  )
  if (authorized.length) {
    await Promise.all(
      authorized.slice(0, 5).map(({ id }) =>
        startAuthorizedProjectMaintenance(payload, id).catch((error: unknown) => {
          payload.logger.warn({ err: error, id }, 'Automatic maintenance is awaiting recovery')
        }),
      ),
    )
    orders = (await read()).docs
  }
  const projects = orders.filter(
    (order) =>
      order.status !== 'cancelled' &&
      (['paid', 'deposit_paid', 'partially_refunded'].includes(order.paymentStatus ?? '') ||
        order.payments?.some(({ status }) => status === 'pending')),
  )
  return (
    <PortalShell section="projects" user={user} locale={locale}>
      <section className="space-y-4" aria-labelledby="projects-heading">
        <h2 id="projects-heading" className="text-xl font-semibold">
          {t('projects')}
        </h2>
        {projects.length === 0 && quoteProjects.length === 0 && (
          <p className="text-sm text-muted">{t('projectsEmpty')}</p>
        )}
        {projects.map((order) => (
          <article
            key={order.id}
            className="space-y-4 rounded-2xl border border-border bg-surface p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold">
                  {order.snapshot.serviceTitle || order.number}
                </h3>
                <p className="text-sm text-muted">{t(`workStatus.${order.status}`)}</p>
              </div>
              <PaymentBadge status={order.paymentStatus} />
            </div>
            {!!order.snapshot.extras?.length && (
              <p className="text-sm text-muted">
                {order.snapshot.extras.map(({ title }) => title).join(' · ')}
              </p>
            )}
            <Link
              href={`/account/orders/${order.id}`}
              className="inline-block text-sm font-medium text-primary underline underline-offset-4"
            >
              {t('projectOrderLink')}
            </Link>
            <ProjectMaintenance payload={payload} order={order} locale={locale} />
          </article>
        ))}
        {quoteProjects.length > 0 && (
          <section className="space-y-4" aria-labelledby="quote-projects-heading">
            <h3 id="quote-projects-heading" className="text-lg font-semibold">
              {quoteText('projects')}
            </h3>
            {quoteProjects.map((quote) => {
              const status = quote.projectStatus
              if (!status || status === 'quote_only') return null
              const reference = quoteText('heading', { number: quote.number ?? String(quote.id) })
              const title = quote.projectName || quote.serviceTitle
              const tone =
                status === 'delivered' || status === 'completed'
                  ? tones.good
                  : status === 'cancelled'
                    ? tones.bad
                    : tones.wait
              return (
                <article
                  key={quote.id}
                  className="space-y-4 rounded-2xl border border-border bg-surface p-5 sm:p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h4 className="text-lg font-semibold">{title || reference}</h4>
                      {title && <p className="text-sm text-muted">{reference}</p>}
                    </div>
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone}`}
                    >
                      {quoteText(`projectStatus.${status}`)}
                    </span>
                  </div>
                  <Link
                    href={`/account/requests/${quote.id}`}
                    className="inline-block text-sm font-medium text-primary underline underline-offset-4"
                  >
                    {quoteText('viewProjectRequest')}
                  </Link>
                </article>
              )
            })}
          </section>
        )}
      </section>
    </PortalShell>
  )
}
