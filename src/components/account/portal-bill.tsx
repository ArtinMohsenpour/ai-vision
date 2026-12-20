import { getFormatter, getTranslations } from 'next-intl/server'

import { Link } from '@/i18n/navigation'
import { payBill } from '@/lib/shop/actions'
import {
  billAwaitingStripe,
  billBelowStripeMinimum,
  billCancelledNote,
  billPayable,
  billPriceNote,
} from '@/lib/shop/bill-visibility'
import { vatRateOf } from '@/lib/shop/config'
import { billLabels } from '@/lib/shop/labels'
import { formatEuros } from '@/lib/shop/money'
import type { VatRate } from '@/lib/shop/types'
import type { Bill, QuoteRequest } from '@/payload-types'
import { CheckoutReturn } from './checkout-return'
import { PayBill } from './pay-bill'
import { BillStatus } from './portal-bills'
import { PortalIcon } from './portal-icons'
import { invoicePdfHref } from './portal-invoices'
import { PortalRecordHeading } from './portal-records'
import styles from './portal-records.module.css'

export async function PortalBill({
  bill,
  request,
  settings,
  locale,
  returning,
  invoices = [],
}: {
  bill: Bill
  request: Pick<QuoteRequest, 'id' | 'number'> | null
  /** Today's Shop settings; the note follows the bill's own VAT rate. */
  settings: { vatRate: VatRate; priceNote: string }
  locale: 'de' | 'en'
  returning: boolean
  /** Invoices of this bill's payments, oldest first. */
  invoices?: { id: number; number: string }[]
}) {
  const [t, portal, format] = await Promise.all([
    getTranslations('Bills'),
    getTranslations('CustomerPortal'),
    getFormatter(),
  ])
  const euros = (cents: number | null | undefined) => formatEuros(cents ?? 0, locale)
  const date = (value: string) => format.dateTime(new Date(value), { dateStyle: 'medium' })
  const labels = billLabels(locale, vatRateOf(String(bill.vatRate ?? 0)))
  const number = bill.number ?? String(bill.id)
  const payable = billPayable(bill) && !(returning && billAwaitingStripe(bill))
  const priceNote = billPriceNote(bill, settings)
  const note =
    priceNote.kind === 'shop'
      ? priceNote.text
      : priceNote.kind === 'zero'
        ? t('vatNote.zero')
        : priceNote.kind === 'reverseCharge'
          ? t('reverseCharge')
          : t(priceNote.rate === 19 ? 'vatNote.standard' : 'vatNote.none')
  const cancelledNote = billCancelledNote(bill)
  const payments = [
    ...(bill.payments ?? [])
      .filter((payment) => ['paid', 'pending', 'failed'].includes(payment.status))
      .map((payment, index) => ({
        key: `stripe-${payment.id ?? payment.checkoutSessionId ?? index}`,
        label: t('paymentKind.stripe'),
        status: portal(`entryStatus.${payment.status}`),
        amount: payment.amount,
        date: payment.paidAt,
      })),
    ...(bill.manualPayments ?? []).map((payment, index) => ({
      key: `manual-${payment.id ?? index}`,
      label: t(`paymentKind.${payment.method ?? 'other'}`),
      status: portal('entryStatus.paid'),
      amount: payment.amount,
      date: payment.date,
    })),
  ].sort((a, b) => (b.date ? Date.parse(b.date) : 0) - (a.date ? Date.parse(a.date) : 0))
  const billing = bill.billing
  const address = [
    billing?.name,
    billing?.company,
    billing?.line1,
    billing?.line2,
    [billing?.postalCode, billing?.city].filter(Boolean).join(' '),
    billing?.country,
    billing?.vatId,
  ].filter(Boolean)

  return (
    <section className={styles.records} aria-labelledby="bill-heading" data-bill-detail="">
      <Link href="/account/payments" className={styles.back}>
        <PortalIcon name="back" />
        {t('back')}
      </Link>
      <PortalRecordHeading
        kind="payments"
        id="bill-heading"
        title={bill.title}
        detail={
          <>
            <span>{t('number', { number })}</span>
            {bill.sentAt && <span>{t('sentOn', { date: date(bill.sentAt) })}</span>}
            {bill.invoiceNumber && (
              <span>{t('invoiceNumber', { number: bill.invoiceNumber })}</span>
            )}
          </>
        }
        status={<BillStatus bill={bill} />}
      />
      {returning && (
        <CheckoutReturn
          paid={bill.payments?.at(-1)?.status === 'paid'}
          failed={['failed', 'expired'].includes(bill.payments?.at(-1)?.status ?? '')}
        />
      )}
      {cancelledNote && (
        <p data-bill-cancelled="" className={styles.notice}>
          {t(cancelledNote)}
        </p>
      )}

      <div className={styles.detailGrid}>
        <section
          className={`${styles.panel} ${styles.summary}`}
          aria-labelledby="bill-summary-heading"
        >
          <h3 id="bill-summary-heading" className={styles.panelTitle}>
            {t('summary')}
          </h3>
          <dl data-bill-totals="" className={styles.totals}>
            <div>
              <dt>{t('subtotal')}</dt>
              <dd>{euros(bill.subtotal)}</dd>
            </div>
            {(bill.discount?.amount ?? 0) > 0 && (
              <div data-bill-discount="">
                <dt>
                  {t('discount', {
                    code: bill.discount?.code ?? '',
                    percent: bill.discount?.percent ?? 0,
                  })}
                </dt>
                <dd>−{euros(bill.discount?.amount)}</dd>
              </div>
            )}
            {(bill.vat ?? 0) > 0 && (
              <div>
                <dt>{t('vat', { rate: bill.vatRate ?? 0 })}</dt>
                <dd>{euros(bill.vat)}</dd>
              </div>
            )}
            <div className={styles.total}>
              <dt>{t('total')}</dt>
              <dd>{euros(bill.total)}</dd>
            </div>
            {(bill.amountPaid ?? 0) > 0 && (
              <div>
                <dt>{t('paid')}</dt>
                <dd>{euros(bill.amountPaid)}</dd>
              </div>
            )}
            {(bill.amountRefunded ?? 0) > 0 && (
              <div>
                <dt>{t('refunded')}</dt>
                <dd>{euros(bill.amountRefunded)}</dd>
              </div>
            )}
            {(bill.amountPaid ?? 0) > 0 && (bill.balanceDue ?? 0) > 0 && (
              <div className={styles.balance}>
                <dt>{t('balanceDue')}</dt>
                <dd>{euros(bill.balanceDue)}</dd>
              </div>
            )}
          </dl>
          {note && <p className={styles.footnote}>{note}</p>}
          {payable && (
            <PayBill amount={euros(bill.balanceDue)} action={payBill.bind(null, locale, bill.id)} />
          )}
          {billBelowStripeMinimum(bill) && (
            <p data-bill-too-small="" className={styles.footnote}>
              {t('tooSmall')}
            </p>
          )}
          {invoices.length > 0 && (
            <div data-bill-invoices="">
              <h4 className={styles.panelTitle}>{t('invoicesTitle')}</h4>
              <ul role="list">
                {invoices.map((invoice) => (
                  <li key={invoice.id}>
                    <a
                      href={invoicePdfHref(invoice.id)}
                      download
                      data-invoice-download=""
                      className="font-medium text-primary underline underline-offset-2 hover:text-foreground"
                    >
                      {t('downloadInvoice', { number: invoice.number })}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <div className={styles.mainColumn}>
          <section className={styles.panel} aria-labelledby="bill-items-heading">
            <h3 id="bill-items-heading" className={styles.panelTitle}>
              {t('lines')}
            </h3>
            {bill.description && <p className={styles.prose}>{bill.description}</p>}
            <ul role="list" data-bill-lines="" className={styles.items}>
              {bill.lines.map((line, index) => (
                <li key={line.id ?? index}>
                  <div>
                    <p className={styles.itemTitle}>{line.title}</p>
                    {line.description && <p className={styles.itemMeta}>{line.description}</p>}
                    <p className={styles.itemMeta}>
                      {line.pricing === 'hourly'
                        ? t('hourly', {
                            hours: labels.formatHours(line.hours ?? 0),
                            rate: labels.formatRate(line.hourlyRate ?? 0),
                          })
                        : t('fixed')}
                    </p>
                    {line.workDate && (
                      <p className={styles.itemMeta}>
                        {t('workDate', { date: date(line.workDate) })}
                      </p>
                    )}
                  </div>
                  <p className={styles.amount}>{euros(line.lineTotal)}</p>
                </li>
              ))}
            </ul>
          </section>

          {payments.length > 0 && (
            <section className={styles.panel} aria-labelledby="bill-activity-heading">
              <h3 id="bill-activity-heading" className={styles.panelTitle}>
                {t('paymentsTitle')}
              </h3>
              <ul role="list" className={styles.items}>
                {payments.map((payment) => (
                  <li key={payment.key}>
                    <div>
                      <p className={styles.itemTitle}>{payment.label}</p>
                      <p className={`${styles.metadata} ${styles.activityMeta}`}>
                        <span>{payment.status}</span>
                        {payment.date && <span>{date(payment.date)}</span>}
                      </p>
                    </div>
                    <p className={styles.amount}>{euros(payment.amount)}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      {(address.length > 0 || request) && (
        <div className={styles.billContext}>
          {address.length > 0 && (
            <section className={styles.panel} aria-labelledby="bill-billing-heading">
              <h3 id="bill-billing-heading" className={styles.panelTitle}>
                {t('billingTitle')}
              </h3>
              <address className={`${styles.prose} not-italic`}>{address.join('\n')}</address>
            </section>
          )}
          {request && (
            <section className={styles.panel} aria-labelledby="bill-request-heading">
              <h3 id="bill-request-heading" className={styles.panelTitle}>
                {t('requestTitle')}
              </h3>
              <Link href={`/account/requests/${request.id}`} className={styles.relatedLink}>
                {t('requestLink', { number: request.number ?? String(request.id) })}
                <PortalIcon name="arrow" />
              </Link>
            </section>
          )}
        </div>
      )}
    </section>
  )
}
