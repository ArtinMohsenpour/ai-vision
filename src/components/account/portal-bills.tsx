import type { ReactNode } from 'react'
import { getFormatter, getTranslations } from 'next-intl/server'

import { buttonClass } from '@/components/site/cms-link'
import { Link } from '@/i18n/navigation'
import { localizedPath } from '@/i18n/routing'
import { billDisplayStatus, billPaidOn, type BillDisplayStatus } from '@/lib/shop/bill-visibility'
import type { MaintenanceInvoice } from '@/lib/shop/maintenance-invoices'
import { standaloneOffer } from '@/lib/shop/maintenance'
import { formatEuros } from '@/lib/shop/money'
import { balancePayable } from '@/lib/shop/order-visibility'
import type { MaintenanceEnrollment, Bill, Order } from '@/payload-types'
import { PortalRecordHeading, PortalRecordRow } from './portal-records'
import { PortalIcon } from './portal-icons'
import styles from './portal-records.module.css'

const openStatuses: readonly BillDisplayStatus[] = ['open', 'processing', 'partly_paid']

const statusTones: Record<BillDisplayStatus, string> = {
  open: 'attention',
  processing: 'attention',
  partly_paid: 'attention',
  paid: 'positive',
  refunded: 'neutral',
  partially_refunded: 'neutral',
  cancelled: 'negative',
}

const historyTimeZone = 'Europe/Berlin'
const historyCalendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: historyTimeZone,
  year: 'numeric',
  month: 'numeric',
})

function historyPeriod(time: number) {
  const parts = historyCalendar.formatToParts(time)
  return {
    year: parts.find(({ type }) => type === 'year')!.value,
    month: String(Number(parts.find(({ type }) => type === 'month')!.value)),
  }
}

type HistoryFilter = { year?: string | string[]; month?: string | string[] }

export async function BillStatus({ bill }: { bill: Bill }) {
  const [t, format] = await Promise.all([getTranslations('Bills'), getFormatter()])
  const status = billDisplayStatus(bill)
  const paidOn = status === 'paid' ? billPaidOn(bill) : null

  return (
    <span data-bill-status="" data-tone={statusTones[status]} className={styles.status}>
      {paidOn
        ? t('status.paidOn', {
            date: format.dateTime(new Date(paidOn), {
              dateStyle: 'medium',
              timeZone: historyTimeZone,
            }),
          })
        : t(`status.${status}`)}
    </span>
  )
}

export async function BillRecordRow({ bill, locale }: { bill: Bill; locale: 'de' | 'en' }) {
  const [t, format] = await Promise.all([getTranslations('Bills'), getFormatter()])
  const number = bill.number ?? String(bill.id)
  return (
    <PortalRecordRow
      kind="payments"
      id={bill.id}
      title={bill.title}
      reference={number}
      date={
        bill.sentAt
          ? t('sentOn', { date: format.dateTime(new Date(bill.sentAt), { dateStyle: 'medium' }) })
          : null
      }
      linkLabel={t('viewBill', { number })}
      status={<BillStatus bill={bill} />}
      amount={formatEuros(bill.total ?? 0, locale)}
    />
  )
}

async function RenewalInvoiceRow({
  invoice,
  locale,
}: {
  invoice: MaintenanceInvoice
  locale: 'de' | 'en'
}) {
  const [t, format] = await Promise.all([getTranslations('MaintenanceBilling'), getFormatter()])
  return (
    <li className={styles.record}>
      <span className={styles.recordIcon}>
        <PortalIcon name="payments" />
      </span>
      <div className={styles.recordCopy}>
        <a href={invoice.url} className={styles.recordLink}>
          {t(invoice.includesHosting ? 'renewalProjectInvoice' : 'renewalInvoice', {
            title: invoice.title,
          })}
        </a>
        <p className={styles.metadata}>
          {invoice.reference && <span>{invoice.reference}</span>}
          <span>
            {format.dateTime(new Date(invoice.date), {
              dateStyle: 'medium',
              timeZone: historyTimeZone,
            })}
          </span>
        </p>
      </div>
      <div className={styles.recordStatus}>
        <span
          className={styles.status}
          data-tone={invoice.status === 'paid' ? 'positive' : 'attention'}
        >
          {t(`renewalStatus.${invoice.status}`)}
        </span>
      </div>
      <p className={styles.recordAmount}>{formatEuros(invoice.amount, locale)}</p>
      <span className={styles.recordArrow}>
        <PortalIcon name="arrow" />
      </span>
    </li>
  )
}

async function MaintenanceOfferRow({
  offer,
  locale,
}: {
  offer: MaintenanceEnrollment
  locale: 'de' | 'en'
}) {
  const t = await getTranslations('MaintenanceBilling')
  const amount = standaloneOffer(offer.monthlyNet, offer.vatRate)
  if (!amount) return null
  return (
    <li className={styles.record}>
      <span className={styles.recordIcon}>
        <PortalIcon name="payments" />
      </span>
      <div className={styles.recordCopy}>
        <a href={`#maintenance-offer-${offer.id}`} className={styles.recordLink}>
          {offer.title}
        </a>
        <p className={styles.metadata}>{t('offerReview')}</p>
      </div>
      <p className={styles.recordAmount}>
        {t('monthly', { amount: formatEuros(amount.total, locale) })}
      </p>
      <span className={styles.recordArrow}>
        <PortalIcon name="arrow" />
      </span>
    </li>
  )
}

export async function PortalBills({
  bills,
  locale,
  maintenance,
  renewals = [],
  maintenanceOffers = [],
  balances = [],
  orders = [],
  historyFilter = {},
}: {
  bills: Bill[]
  locale: 'de' | 'en'
  maintenance?: ReactNode
  renewals?: MaintenanceInvoice[]
  maintenanceOffers?: MaintenanceEnrollment[]
  balances?: Order[]
  orders?: Order[]
  historyFilter?: HistoryFilter
}) {
  const [t, orderText, format] = await Promise.all([
    getTranslations('Bills'),
    getTranslations('CustomerPortal'),
    getFormatter(),
  ])
  const filterYear =
    typeof historyFilter.year === 'string' && /^\d{4}$/.test(historyFilter.year)
      ? historyFilter.year
      : ''
  const filterMonth =
    typeof historyFilter.month === 'string' && /^(0?[1-9]|1[0-2])$/.test(historyFilter.month)
      ? String(Number(historyFilter.month))
      : ''
  const filtered = Boolean(filterYear || filterMonth)
  const formatPaymentDate = (time: number) =>
    format.dateTime(new Date(time), { dateStyle: 'medium', timeZone: historyTimeZone })

  const orderPayments = orders.flatMap((order) => {
    const number = order.number ?? String(order.id)
    const project = order.snapshot.serviceTitle || number
    const entries = [
      ...(order.payments ?? []).flatMap((payment, index) => {
        if (payment.status !== 'paid' || payment.amount <= 0) return []
        const refunded = payment.refunded ?? 0
        const status: BillDisplayStatus =
          refunded >= payment.amount ? 'refunded' : refunded > 0 ? 'partially_refunded' : 'paid'
        return [
          {
            key: `stripe-${payment.id ?? index}`,
            kind: payment.kind,
            status,
            time: Date.parse(payment.paidAt ?? ''),
            amount: payment.amount,
          },
        ]
      }),
      ...(order.manualPayments ?? []).flatMap((payment, index) => {
        if (!payment.amount || payment.amount <= 0) return []
        return [
          {
            key: `manual-${payment.id ?? index}`,
            kind: payment.method ?? 'other',
            status: 'paid' as const,
            time: Date.parse(payment.date),
            amount: payment.amount,
          },
        ]
      }),
    ]
    return entries.map(({ key, kind, status, time, amount }) => ({
      group: 'history' as const,
      time,
      row: (
        <PortalRecordRow
          key={`order-${order.id}-${key}`}
          kind="orders"
          id={order.id}
          title={t('orderPayment', { kind: orderText(`paymentKind.${kind}`), project })}
          reference={number}
          date={Number.isFinite(time) ? formatPaymentDate(time) : null}
          linkLabel={orderText('viewOrder', { number })}
          status={
            <span className={styles.status} data-tone={statusTones[status]}>
              {t(`status.${status}`)}
            </span>
          }
          amount={formatEuros(amount, locale)}
        />
      ),
    }))
  })
  const rows = [
    ...bills.map((bill) => {
      const open = openStatuses.includes(billDisplayStatus(bill))
      return {
        group: open ? 'open' : 'history',
        time: Date.parse((open ? null : billPaidOn(bill)) ?? bill.sentAt ?? bill.createdAt),
        row: <BillRecordRow key={`bill-${bill.id}`} bill={bill} locale={locale} />,
      }
    }),
    ...orderPayments,
    ...maintenanceOffers.map((offer) => ({
      group: 'open',
      time: Date.parse(offer.sentAt ?? offer.createdAt),
      row: <MaintenanceOfferRow key={`maintenance-${offer.id}`} offer={offer} locale={locale} />,
    })),
    ...balances.map((order) => ({
      group: 'open',
      time: Date.parse(order.balanceRequestedAt ?? order.createdAt),
      row: (
        <PortalRecordRow
          key={`balance-${order.id}`}
          kind="orders"
          id={order.id}
          href={`/account/orders/${order.id}#order-heading`}
          title={t('orderBalance', {
            project: order.snapshot.serviceTitle || order.number || String(order.id),
          })}
          reference={order.number ?? String(order.id)}
          date={
            order.balanceRequestedAt
              ? format.dateTime(new Date(order.balanceRequestedAt), { dateStyle: 'medium' })
              : null
          }
          linkLabel={t('viewOrderBalance')}
          amount={formatEuros(order.balanceDue ?? 0, locale)}
          status={
            <span className={styles.status} data-tone="attention">
              {t(balancePayable(order) ? 'status.open' : 'status.processing')}
            </span>
          }
        />
      ),
    })),
    ...renewals.map((invoice) => ({
      group: invoice.status === 'open' ? 'open' : 'history',
      time: invoice.date,
      row: <RenewalInvoiceRow key={`renewal-${invoice.id}`} invoice={invoice} locale={locale} />,
    })),
  ].sort((a, b) => (b.time || 0) - (a.time || 0))
  const openPayments = rows.filter(({ group }) => group === 'open')
  const years = new Set(filterYear ? [filterYear] : [])
  const history = rows
    .filter(({ group }) => group === 'history')
    .filter(({ time }) => {
      if (!Number.isFinite(time)) return !filtered
      const { year, month } = historyPeriod(time)
      years.add(year)
      return (!filterYear || year === filterYear) && (!filterMonth || month === filterMonth)
    })
  const monthNames = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' })
  const selectClass = 'mt-1 h-9 rounded-lg border border-border bg-background px-2 text-sm'

  return (
    <section className={styles.records} aria-labelledby="bills-heading">
      <PortalRecordHeading
        kind="payments"
        id="bills-heading"
        title={t('title')}
        detail={t('intro')}
      />
      <section className={styles.listPanel} aria-labelledby="bills-open">
        <h3 id="bills-open" className={styles.listHeading}>
          {t('groups.open')}
        </h3>
        {openPayments.length > 0 ? (
          <ul role="list">{openPayments.map(({ row }) => row)}</ul>
        ) : (
          <p className="p-4 text-sm text-muted">{t('emptyGroups.open')}</p>
        )}
      </section>
      <section className={styles.listPanel} aria-labelledby="bills-history">
        <details open>
          <summary className={styles.disclosureHeading}>
            <h3 id="bills-history">
              {t('groups.history')}
              <PortalIcon name="chevronDown" />
            </h3>
          </summary>
          <form
            key={`${filterYear}-${filterMonth}`}
            action={localizedPath(locale, '/account/payments#bills-history')}
            method="get"
            className="flex flex-wrap items-end gap-3 border-b border-border p-4"
          >
            <div className="flex flex-col text-sm font-medium">
              <label htmlFor="history-year">{t('historyFilters.year')}</label>
              <select
                id="history-year"
                name="year"
                defaultValue={filterYear}
                className={selectClass}
              >
                <option value="">{t('historyFilters.allYears')}</option>
                {[...years]
                  .sort((a, b) => Number(b) - Number(a))
                  .map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
              </select>
            </div>
            <div className="flex flex-col text-sm font-medium">
              <label htmlFor="history-month">{t('historyFilters.month')}</label>
              <select
                id="history-month"
                name="month"
                defaultValue={filterMonth}
                className={selectClass}
              >
                <option value="">{t('historyFilters.allMonths')}</option>
                {Array.from({ length: 12 }, (_, index) => (
                  <option key={index} value={index + 1}>
                    {monthNames.format(new Date(Date.UTC(2020, index, 1)))}
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" className={buttonClass('primary', 'compact')}>
              {t('historyFilters.apply')}
            </button>
            {filtered && (
              <Link
                href="/account/payments#bills-history"
                className={buttonClass('secondary', 'compact')}
              >
                {t('historyFilters.clear')}
              </Link>
            )}
          </form>
          {history.length > 0 ? (
            <ul role="list">{history.map(({ row }) => row)}</ul>
          ) : (
            <p className="p-4 text-sm text-muted">
              {filtered ? t('historyFilters.empty') : t('emptyGroups.history')}
            </p>
          )}
        </details>
      </section>
      {maintenance}
    </section>
  )
}
