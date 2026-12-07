import { getFormatter, getTranslations } from 'next-intl/server'

import { Link } from '@/i18n/navigation'
import { submitMaintenance } from '@/lib/shop/maintenance-actions'
import { maintenanceCancellation } from '@/lib/shop/maintenance-calendar'
import {
  maintenanceCanStart,
  maintenanceIsOpen,
  maintenanceOffer,
  projectBillingName,
  type Billing,
  type MaintenanceReference,
  type MaintenanceTarget,
} from '@/lib/shop/maintenance'
import { formatEuros } from '@/lib/shop/money'
import type { Order } from '@/payload-types'
import { MaintenanceForm, MaintenanceReturning } from './maintenance-form'

const invoiceStatuses = [
  'paid',
  'failed',
  'processing',
  'void',
  'uncollectible',
  'refunded',
  'partially_refunded',
  'disputed',
] as const
const planStatuses = [
  'active',
  'authorized',
  'needs_setup',
  'checkout',
  'canceled',
  'incomplete',
  'past_due',
  'unpaid',
  'paused',
  'trialing',
  'incomplete_expired',
  'expired',
] as const

export async function PortalMaintenance({
  order,
  locale,
  summary = false,
  returning = false,
}: {
  order: Order
  locale: 'de' | 'en'
  summary?: boolean
  returning?: boolean
}) {
  const offer = maintenanceOffer(order)
  if (!offer) return null
  return (
    <MaintenanceCard
      reference={{ kind: 'order', id: order.id }}
      title={projectBillingName(offer, locale)}
      description={`${order.snapshot.serviceTitle} · ${order.number ?? order.id}`}
      offer={offer}
      billing={order.maintenanceBilling}
      canStart={maintenanceCanStart(order) && order.maintenanceBilling?.status !== 'canceled'}
      locale={locale}
      returning={returning}
      summary={summary}
      includesHosting={offer.includesHosting}
    />
  )
}

export async function MaintenanceCard({
  reference,
  title,
  description,
  offer,
  billing,
  canStart,
  locale,
  summary = false,
  returning = false,
  replacementWaiting = false,
  includesHosting = false,
}: {
  replacementWaiting?: boolean
  includesHosting?: boolean
  reference: MaintenanceReference
  title: string
  description?: string | null
  offer: NonNullable<MaintenanceTarget['offer']>
  billing?: Billing | null
  canStart: boolean
  locale: 'de' | 'en'
  summary?: boolean
  returning?: boolean
}) {
  const [t, format] = await Promise.all([getTranslations('MaintenanceBilling'), getFormatter()])
  const status = planStatuses.find((status) => status === billing?.status)
  const open = maintenanceIsOpen(status)
  const scheduled = open && Boolean(billing?.endsAt)
  const display = replacementWaiting
    ? 'replacementWaiting'
    : scheduled
      ? 'ending'
      : (status ?? (canStart ? 'available' : 'waiting'))
  const date = (value: string | Date, timeZone = 'Europe/Berlin') =>
    format.dateTime(new Date(value), { dateStyle: 'medium', timeZone })
  const renewal = billing?.renewsAt ? new Date(billing.renewsAt) : null
  const now = new Date()
  const cancellation = renewal && renewal > now ? maintenanceCancellation(renewal, now) : null
  const invoiceStatus = invoiceStatuses.find((status) => status === billing?.invoiceStatus)
  const amount = formatEuros(offer.total, locale)
  const path = `/account/orders/${reference.id}` as const
  const nextBill =
    renewal && (scheduled && billing?.endsAt ? renewal < new Date(billing.endsAt) : open)

  return (
    <section
      className="scroll-mt-24 rounded-2xl border border-border bg-tint p-5 sm:p-6"
      aria-label={title}
      id={reference.kind === 'enrollment' ? `maintenance-offer-${reference.id}` : undefined}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">{title}</h3>
          {description && <p className="text-sm text-muted">{description}</p>}
        </div>
        <span className="rounded-full bg-chip px-3 py-1 text-xs">{t(`status.${display}`)}</span>
      </div>
      <p className="mt-3 text-base font-semibold">{t('monthly', { amount })}</p>
      {offer.vatRate > 0 && (
        <p className="text-xs text-muted">{t('vat', { rate: offer.vatRate })}</p>
      )}
      {nextBill && renewal && (
        <p className="mt-2 text-sm text-muted">{t('renews', { date: date(renewal) })}</p>
      )}
      {billing?.endsAt && (
        <p className="mt-2 text-sm">{t('ends', { date: date(billing.endsAt) })}</p>
      )}
      {invoiceStatus && <p className="mt-2 text-sm text-muted">{t(`invoice.${invoiceStatus}`)}</p>}
      {summary ? (
        <Link
          href={path}
          className="mt-4 inline-block text-sm font-medium text-primary underline underline-offset-4"
        >
          {t(includesHosting ? 'manageSubscription' : 'manage')}
        </Link>
      ) : (
        <div className="mt-4 space-y-4">
          {replacementWaiting && <p className="text-sm text-muted">{t('replacementNote')}</p>}
          {returning && !open && status === 'checkout' && <MaintenanceReturning />}
          {status === 'authorized' && (
            <MaintenanceForm
              operation="withdraw"
              action={submitMaintenance.bind(
                null,
                locale,
                reference.id,
                'withdraw',
                reference.kind,
              )}
            />
          )}
          {canStart &&
            !open &&
            status !== 'authorized' &&
            !(returning && status === 'checkout') && (
              <>
                <p className="text-sm text-muted">{t('billingTerms')}</p>
                <MaintenanceForm
                  operation="activate"
                  action={submitMaintenance.bind(
                    null,
                    locale,
                    reference.id,
                    'activate',
                    reference.kind,
                  )}
                  amount={amount}
                  price={offer.total}
                />
              </>
            )}
          {billing?.invoiceUrl?.startsWith('https://invoice.stripe.com/') && (
            <a
              href={billing.invoiceUrl}
              className="inline-block text-sm font-medium text-primary underline underline-offset-4"
            >
              {t('viewInvoice')}
            </a>
          )}
          {status &&
            status !== 'checkout' &&
            status !== 'expired' &&
            status !== 'authorized' &&
            status !== 'needs_setup' && (
              <MaintenanceForm
                operation="portal"
                action={submitMaintenance.bind(
                  null,
                  locale,
                  reference.id,
                  'portal',
                  reference.kind,
                )}
              />
            )}
          {open && !scheduled && cancellation && (
            <details className="rounded-xl border border-border p-3 text-sm">
              <summary className="cursor-pointer font-medium">{t(includesHosting ? 'cancelSubscription' : 'reviewCancellation')}</summary>
              <p className="my-3 text-muted">
                {t('cutoff', { date: date(cancellation.cutoff, 'UTC') })}
              </p>
              <p className="my-3">{t('confirmEnd', { date: date(cancellation.ends) })}</p>
              <MaintenanceForm
                operation="cancel"
                action={submitMaintenance.bind(
                  null,
                  locale,
                  reference.id,
                  'cancel',
                  reference.kind,
                )}
                ends={cancellation.ends.toISOString()}
              />
            </details>
          )}
        </div>
      )}
    </section>
  )
}
