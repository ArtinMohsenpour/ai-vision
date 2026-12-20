import { getFormatter, getTranslations } from 'next-intl/server'

import type { InvoiceData } from '@/lib/invoices/types'
import { formatEuros } from '@/lib/shop/money'
import type { Invoice } from '@/payload-types'
import { PortalIcon } from './portal-icons'
import { PortalRecordEmpty, PortalRecordHeading } from './portal-records'
import styles from './portal-records.module.css'

/** The download address of an invoice PDF (an API route: never localized). */
export const invoicePdfHref = (id: number) => `/api/invoice-pdf/${id}`

/** Every invoice of the customer, newest first, each with a PDF download. */
export async function PortalInvoices({
  invoices,
  locale,
}: {
  invoices: Invoice[]
  locale: 'de' | 'en'
}) {
  const [t, format] = await Promise.all([getTranslations('Invoices'), getFormatter()])
  return (
    <section className={styles.records} aria-labelledby="invoices-heading">
      <PortalRecordHeading
        kind="invoices"
        id="invoices-heading"
        title={t('title')}
        detail={t('intro')}
      />
      {invoices.length === 0 ? (
        <PortalRecordEmpty kind="invoices" title={t('emptyTitle')} description={t('emptyBody')} />
      ) : (
        <ul role="list" className={styles.listPanel} data-invoice-list="">
          {invoices.map((invoice) => {
            const data = invoice.data as Partial<InvoiceData>
            const reference = data.reference
            const forText = reference
              ? `${t(reference.type === 'order' ? 'forOrder' : 'forBill', { number: reference.number })}${reference.title ? ` · ${reference.title}` : ''}`
              : null
            return (
              <li key={invoice.id} className={styles.record} data-invoice-row="">
                <span className={styles.recordIcon}>
                  <PortalIcon name="invoices" />
                </span>
                <div className={styles.recordCopy}>
                  <a
                    href={invoicePdfHref(invoice.id)}
                    download
                    aria-label={t('download', { number: invoice.number })}
                    className={styles.recordLink}
                  >
                    {invoice.number}
                  </a>
                  <p className={styles.metadata}>
                    <span>{t(`kind.${invoice.kind}`)}</span>
                    <span>
                      {t('issuedOn', {
                        date: format.dateTime(new Date(invoice.issuedAt), { dateStyle: 'medium' }),
                      })}
                    </span>
                    {forText && <span>{forText}</span>}
                  </p>
                </div>
                <div className={styles.recordStatus}>
                  {invoice.testMode && (
                    <span className={styles.status} data-tone="neutral">
                      {t('test')}
                    </span>
                  )}
                </div>
                <p className={styles.recordAmount}>{formatEuros(invoice.amount, locale)}</p>
                <span className={styles.recordArrow} aria-hidden="true">
                  <PortalIcon name="download" />
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
