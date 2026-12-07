import { getTranslations } from 'next-intl/server'

import { Link } from '@/i18n/navigation'
import { submitMaintenance } from '@/lib/shop/maintenance-actions'
import {
  enrollmentCanStart,
  maintenanceCanStart,
  maintenanceIsOpen,
  maintenanceOffer,
  standaloneOffer,
  replacementReference,
} from '@/lib/shop/maintenance'
import { formatEuros } from '@/lib/shop/money'
import type { MaintenanceEnrollment, MaintenancePlan, Order } from '@/payload-types'
import { MaintenanceForm } from './maintenance-form'
import { MaintenanceCard, PortalMaintenance } from './portal-maintenance'
import { PortalIcon } from './portal-icons'
import styles from './portal-records.module.css'

export async function MaintenanceSection({
  orders,
  subscriptions,
  plans,
  vatRate,
  locale,
  returning,
}: {
  orders: Order[]
  subscriptions: MaintenanceEnrollment[]
  plans: MaintenancePlan[]
  vatRate: 0 | 19
  locale: 'de' | 'en'
  returning?: string
}) {
  const t = await getTranslations('MaintenanceBilling')
  const euros = (cents: number) => formatEuros(cents, locale)
  const projectPlans = orders.filter(
    (order) =>
      maintenanceOffer(order) && (maintenanceCanStart(order) || order.maintenanceBilling?.status),
  )
  const enrolled = subscriptions.flatMap((record) => {
    const offer = standaloneOffer(record.monthlyNet, record.vatRate)
    const previous = replacementReference(record)
    const previousPlan =
      previous?.kind === 'order'
        ? orders.find(({ id }) => id === previous.id)
        : previous
          ? subscriptions.find(({ id }) => id === previous.id)
          : null
    const replacementWaiting = Boolean(
      previous &&
      !['canceled', 'incomplete_expired'].includes(previousPlan?.maintenanceBilling?.status ?? ''),
    )
    return offer ? [{ record, offer, replacementWaiting }] : []
  })
  const monthly = [
    ...enrolled.map(({ record, offer }) => [record.maintenanceBilling, offer] as const),
    ...projectPlans.map((order) => [order.maintenanceBilling, maintenanceOffer(order)] as const),
  ].reduce(
    (sum, [billing, offer]) => sum + (maintenanceIsOpen(billing?.status) ? (offer?.total ?? 0) : 0),
    0,
  )

  const currentPlans = new Set(
    subscriptions.flatMap((record) => {
      const plan = typeof record.plan === 'object' ? record.plan?.id : record.plan
      const status = record.maintenanceBilling?.status
      return plan && (!status || status === 'checkout' || maintenanceIsOpen(status)) ? [plan] : []
    }),
  )
  const available = plans.flatMap((plan) => {
    const offer = standaloneOffer(plan.monthlyNet, vatRate)
    return offer && !currentPlans.has(plan.id) ? [{ plan, offer }] : []
  })
  const subscriptionsToShow = [
    ...projectPlans.map((order) => ({
      ongoing: maintenanceIsOpen(order.maintenanceBilling?.status),
      card: <PortalMaintenance key={`project-${order.id}`} order={order} locale={locale} summary />,
    })),
    ...enrolled.map(({ record, offer, replacementWaiting }) => ({
      ongoing: maintenanceIsOpen(record.maintenanceBilling?.status),
      card: (
        <MaintenanceCard
          key={`enrollment-${record.id}`}
          reference={{ kind: 'enrollment', id: record.id }}
          title={record.title || t('basic')}
          description={record.description}
          offer={offer}
          billing={record.maintenanceBilling}
          canStart={enrollmentCanStart(record) && !replacementWaiting}
          replacementWaiting={replacementWaiting}
          locale={locale}
          returning={returning === String(record.id)}
        />
      ),
    })),
  ].sort((a, b) => Number(b.ongoing) - Number(a.ongoing))

  return (
    <section className="space-y-4" aria-labelledby="maintenance-heading">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id="maintenance-heading" className="text-xl font-semibold">
            {t('heading')}
          </h3>
          <Link
            href="/account/projects"
            className="mt-2 inline-block text-sm text-primary underline underline-offset-4"
          >
            {t('projectPlansLink')}
          </Link>
        </div>
        {monthly > 0 && (
          <p className="rounded-lg border border-border bg-tint px-3 py-2 text-sm font-medium">
            {t('monthlyTotal', { amount: euros(monthly) })}
          </p>
        )}
      </header>
      {subscriptionsToShow.length > 0 && (
        <section className="space-y-3" aria-labelledby="current-subscriptions-heading">
          <h4 id="current-subscriptions-heading" className="font-semibold">
            {t('yourSubscriptions')}
          </h4>
          <div className="grid gap-3">{subscriptionsToShow.map(({ card }) => card)}</div>
        </section>
      )}
      {available.length > 0 && (
        <details className={styles.listPanel} open={monthly === 0}>
          <summary className={styles.disclosureHeading}>
            <h4>
              {t('availablePlans')}
              <PortalIcon name="chevronDown" />
            </h4>
          </summary>
          <div className="grid gap-3 p-4 md:grid-cols-2">
            {available.map(({ plan, offer }) => (
              <article key={plan.id} className="rounded-2xl border border-border bg-tint p-5">
                <h5 className="text-lg font-semibold">{plan.title}</h5>
                {plan.description && <p className="mt-1 text-sm text-muted">{plan.description}</p>}
                <p className="mt-3 font-semibold">{t('monthly', { amount: euros(offer.total) })}</p>
                {vatRate > 0 && <p className="text-xs text-muted">{t('vat', { rate: vatRate })}</p>}
                <details className="mt-4">
                  <summary className="w-fit cursor-pointer font-medium text-primary">
                    {t('choosePlan')}
                  </summary>
                  <p className="my-3 text-sm text-muted">{t('billingTerms')}</p>
                  <MaintenanceForm
                    operation="subscribe"
                    action={submitMaintenance.bind(null, locale, plan.id, 'subscribe', 'catalog')}
                    amount={euros(offer.total)}
                    price={offer.total}
                  />
                </details>
              </article>
            ))}
          </div>
        </details>
      )}
      {!enrolled.length && !projectPlans.length && !available.length && (
        <p className="text-sm text-muted">{t('noPlans')}</p>
      )}
    </section>
  )
}
