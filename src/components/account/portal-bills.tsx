import { getFormatter, getTranslations } from 'next-intl/server'

import { billDisplayStatus, billPaidOn, type BillDisplayStatus } from '@/lib/shop/bill-visibility'
import { formatEuros } from '@/lib/shop/money'
import type { Bill } from '@/payload-types'
import { PortalRecordEmpty, PortalRecordHeading, PortalRecordRow } from './portal-records'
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

export async function PortalBills({ bills, locale }: { bills: Bill[]; locale: 'de' | 'en' }) {
  const t = await getTranslations('Bills')
  const open: Bill[] = []
  const history: Bill[] = []
  for (const bill of bills) {
    const group = openStatuses.includes(billDisplayStatus(bill)) ? open : history
    group.push(bill)
  }

  return (
    <section className={styles.records} aria-labelledby="bills-heading">
      <PortalRecordHeading
        kind="payments"
        id="bills-heading"
        title={t('title')}
        detail={t('intro')}
      />
      {bills.length === 0 && (
        <PortalRecordEmpty kind="payments" title={t('emptyTitle')} description={t('emptyBody')} />
      )}
      {(['open', 'history'] as const).map((group) => {
        const records = group === 'open' ? open : history
        if (!records.length) return null

        return (
          <section key={group} className={styles.listPanel} aria-labelledby={`bills-${group}`}>
            <h3 id={`bills-${group}`} className={styles.listHeading}>
              {t(`groups.${group}`)}
            </h3>
            <ul role="list">
              {records.map((bill) => (
                <BillRecordRow key={bill.id} bill={bill} locale={locale} />
              ))}
            </ul>
          </section>
        )
      })}
    </section>
  )
}
