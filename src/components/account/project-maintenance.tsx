import { getTranslations } from 'next-intl/server'
import type { Payload } from 'payload'

import { submitMaintenance } from '@/lib/shop/maintenance-actions'
import { maintenanceCanStart, maintenanceOffer } from '@/lib/shop/maintenance'
import { projectMaintenanceOffers } from '@/lib/shop/project-maintenance-offers'
import { formatEuros } from '@/lib/shop/money'
import type { Order } from '@/payload-types'
import { MaintenanceForm } from './maintenance-form'
import { PortalMaintenance } from './portal-maintenance'

export async function ProjectMaintenance({
  payload,
  order,
  locale,
  returning = false,
}: {
  payload: Payload
  order: Order
  locale: 'de' | 'en'
  returning?: boolean
}) {
  if (maintenanceOffer(order))
    return <PortalMaintenance order={order} locale={locale} returning={returning} />
  const choices = await projectMaintenanceOffers(payload, order)
  if (!choices.length) return null
  const t = await getTranslations('MaintenanceBilling')
  return (
    <section className="space-y-3" aria-label={t('projectOptions')}>
      <h3 className="font-semibold">{t('projectOptions')}</h3>
      {!maintenanceCanStart(order) && <p className="text-sm text-muted">{t('status.waiting')}</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {choices.map((offer) => {
          const amount = formatEuros(offer.total, locale)
          return (
            <article key={offer.plan} className="rounded-2xl border border-border bg-tint p-4">
              <h4 className="font-semibold">{t(offer.plan)}</h4>
              <p className="mt-1 text-sm">{t('monthly', { amount })}</p>
              {maintenanceCanStart(order) && (
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm font-medium text-primary">
                    {t('choosePlan')}
                  </summary>
                  <p className="my-3 text-sm text-muted">{t('billingTerms')}</p>
                  <MaintenanceForm
                    operation="activate"
                    plan={offer.plan}
                    amount={amount}
                    price={offer.total}
                    action={submitMaintenance.bind(null, locale, order.id, 'activate', 'order')}
                  />
                </details>
              )}
            </article>
          )
        })}
      </div>
    </section>
  )
}
