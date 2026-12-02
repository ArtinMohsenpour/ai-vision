import type { ReactNode } from 'react'
import { getFormatter, getTranslations } from 'next-intl/server'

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

export async function BillStatus({ bill }: { bill: Bill }) {
  const [t, format] = await Promise.all([getTranslations('Bills'), getFormatter()])
  const status = billDisplayStatus(bill)
  const paidOn = status === 'paid' ? billPaidOn(bill) : null

  return (
    <span data-bill-status="" data-tone={statusTones[status]} className={styles.status}>
      {paidOn
        ? t('status.paidOn', {
            date: format.dateTime(new Date(paidOn), { dateStyle: 'medium' }),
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
          {t('renewalInvoice', { title: invoice.title })}
        </a>
        <p className={styles.metadata}>
          {invoice.reference && <span>{invoice.reference}</span>}
          <span>{format.dateTime(new Date(invoice.created), { dateStyle: 'medium' })}</span>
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
}: {
  bills: Bill[]
  locale: 'de' | 'en'
  maintenance?: ReactNode
  renewals?: MaintenanceInvoice[]
  maintenanceOffers?: MaintenanceEnrollment[]
  balances?: Order[]
}) {
  const [t, format] = await Promise.all([getTranslations('Bills'), getFormatter()])
  const rows = [
    ...bills.map((bill) => ({
      group: openStatuses.includes(billDisplayStatus(bill)) ? 'open' : 'history',
      time: Date.parse(bill.sentAt ?? bill.createdAt),
      row: <BillRecordRow key={bill.id} bill={bill} locale={locale} />,
    })),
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
      time: invoice.created,
      row: <RenewalInvoiceRow key={invoice.id} invoice={invoice} locale={locale} />,
    })),
  ].sort((a, b) => b.time - a.time)

  return (
    <section className={styles.records} aria-labelledby="bills-heading">
      <PortalRecordHeading
        kind="payments"
        id="bills-heading"
        title={t('title')}
        detail={t('intro')}
      />
      {(['open', 'history'] as const).map((group) => {
        const records = rows.filter((entry) => entry.group === group)
        return (
          <section key={group} className={styles.listPanel} aria-labelledby={`bills-${group}`}>
            <h3 id={`bills-${group}`} className={styles.listHeading}>
              {t(`groups.${group}`)}
            </h3>
            {records.length ? (
              <ul role="list">{records.map(({ row }) => row)}</ul>
            ) : (
              <p className="p-4 text-sm text-muted">{t(`emptyGroups.${group}`)}</p>
            )}
          </section>
        )
      })}
      {maintenance}
    </section>
  )
}
