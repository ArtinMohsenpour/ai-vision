import type { ReactNode } from 'react'
import { getFormatter, getTranslations } from 'next-intl/server'

import { Link } from '@/i18n/navigation'
import { paymentKeyFor } from '@/lib/invoices/issue'
import { payBalance } from '@/lib/shop/actions'
import { formatEuros } from '@/lib/shop/money'
import { awaitingStripe, balancePayable } from '@/lib/shop/order-visibility'
import type { Order } from '@/payload-types'
import { CheckoutReturn } from './checkout-return'
import { PaymentBadge } from './order-status'
import { PayBalance } from './pay-balance'
import { invoicePdfHref } from './portal-invoices'
import styles from './portal.module.css'

export async function PortalOrder({
  order,
  locale,
  returning,
  projectMaintenance,
  invoices = {},
}: {
  order: Order
  locale: 'de' | 'en'
  returning: boolean
  projectMaintenance?: ReactNode
  /** The order's invoices by payment key (`paymentKeyFor`). */
  invoices?: Record<string, { id: number; number: string }>
}) {
  const t = await getTranslations('CustomerPortal')
  const format = await getFormatter()
  const euros = (cents: number | null | undefined) => formatEuros(cents ?? 0, locale)
  const date = (value: string | null | undefined) =>
    value ? format.dateTime(new Date(value), { dateStyle: 'medium' }) : ''
  const { snapshot } = order
  const answers = snapshot.answers ?? []
  const oneOffAnswers = answers.filter((answer) => (answer.price ?? 0) > 0)
  const recurringAnswers = answers.filter((answer) => (answer.recurringPrice ?? 0) > 0)
  const number = order.number ?? String(order.id)
  const balanceDue = balancePayable(order)
  const payments = [
    ...(order.payments ?? [])
      // Abandoned or expired Stripe sessions are not payments.
      .filter((payment) => ['paid', 'pending', 'failed'].includes(payment.status))
      .map((payment) => ({
        key: payment.id ?? payment.checkoutSessionId ?? '',
        label: t(`paymentKind.${payment.kind}`),
        status: t(`entryStatus.${payment.status}`),
        amount: payment.amount,
        date: date(payment.paidAt),
        invoice: invoices[paymentKeyFor({ type: 'order', doc: order }, payment, false)] ?? null,
      })),
    ...(order.manualPayments ?? []).map((payment) => ({
      key: payment.id ?? payment.date,
      label: t(`paymentKind.${payment.method ?? 'other'}`),
      status: t('entryStatus.paid'),
      amount: payment.amount,
      date: date(payment.date),
      invoice: invoices[paymentKeyFor({ type: 'order', doc: order }, payment, true)] ?? null,
    })),
  ]
  const billing = order.billing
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
    <section className={styles.card} aria-labelledby="order-heading">
      {returning && (
        <CheckoutReturn
          paid={order.payments?.at(-1)?.status === 'paid'}
          failed={['failed', 'expired'].includes(order.payments?.at(-1)?.status ?? '')}
          serviceSlug={snapshot.serviceSlug}
        />
      )}
      <Link href="/account/orders" className="text-sm text-muted hover:text-foreground">
        ← {t('backToOrders')}
      </Link>
      <div className={`${styles.cardHeading} mt-3`}>
        <h2 id="order-heading">{t('orderHeading', { number })}</h2>
        <p>
          {snapshot.serviceTitle} · {t('orderDate', { date: date(order.createdAt) })}
        </p>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <PaymentBadge status={order.paymentStatus} />
        <span className="text-sm text-muted">{t(`workStatus.${order.status}`)}</span>
      </div>

      {balanceDue && !(returning && awaitingStripe(order)) && (
        <PayBalance
          amount={euros(order.balanceDue)}
          action={payBalance.bind(null, locale, order.id)}
        />
      )}

      {projectMaintenance && <div className="mt-6">{projectMaintenance}</div>}

      <h3 className="mt-8 text-sm font-semibold tracking-wide text-muted uppercase">
        {t('items')}
      </h3>
      <dl data-order-items="" className="mt-3 space-y-1.5 text-sm">
        <div className="flex justify-between gap-4">
          <dt>{snapshot.baseName}</dt>
          <dd className="tabular-nums">{euros(snapshot.basePrice)}</dd>
        </div>
        {oneOffAnswers.map((answer) => (
          <div key={answer.id ?? answer.answerId} className="flex justify-between gap-4 text-muted">
            <dt>+ {answer.answer}</dt>
            <dd className="tabular-nums">{euros(answer.price)}</dd>
          </div>
        ))}
        {(snapshot.extras ?? []).map((extra) => (
          <div key={extra.id ?? extra.extraId} className="flex justify-between gap-4 text-muted">
            <dt>+ {extra.title}</dt>
            <dd className="tabular-nums">{euros(extra.price)}</dd>
          </div>
        ))}
        {(snapshot.discount?.amount ?? 0) > 0 && (
          <div data-order-discount="" className="flex justify-between gap-4 text-primary">
            <dt>
              {t('discount', {
                code: snapshot.discount?.code ?? '',
                percent: snapshot.discount?.percent ?? 0,
              })}
            </dt>
            <dd className="tabular-nums">−{euros(snapshot.discount?.amount)}</dd>
          </div>
        )}
        {(snapshot.vat ?? 0) > 0 && (
          <div className="flex justify-between gap-4 text-muted">
            <dt>{t('vat', { rate: snapshot.vatRate ?? 0 })}</dt>
            <dd className="tabular-nums">{euros(snapshot.vat)}</dd>
          </div>
        )}
      </dl>
      <dl className="mt-3 space-y-1.5 border-t border-border pt-3 text-sm">
        <div className="flex justify-between gap-4 text-base font-semibold">
          <dt>{t('total')}</dt>
          <dd className="tabular-nums">{euros(snapshot.total)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt>{t('paid')}</dt>
          <dd className="tabular-nums">{euros(order.amountPaid)}</dd>
        </div>
        {(order.amountRefunded ?? 0) > 0 && (
          <div className="flex justify-between gap-4">
            <dt>{t('refunded')}</dt>
            <dd className="tabular-nums">{euros(order.amountRefunded)}</dd>
          </div>
        )}
        {(order.balanceDue ?? 0) > 0 && order.paymentStatus !== 'unpaid' && (
          <div className="flex justify-between gap-4">
            <dt>{t('balanceDue')}</dt>
            <dd className="tabular-nums">{euros(order.balanceDue)}</dd>
          </div>
        )}
        <div className="flex justify-between gap-4 text-muted">
          <dt>{t('delivery')}</dt>
          <dd>{t('deliveryDays', { days: snapshot.deliveryDays ?? 0 })}</dd>
        </div>
      </dl>
      {answers.length > 0 && (
        <div data-order-answers="" className="mt-6">
          <h3 className="text-sm font-semibold tracking-wide text-muted uppercase">
            {t('answers')}
          </h3>
          <dl className="mt-3 space-y-2 text-sm">
            {answers.map((answer) => (
              <div key={answer.id ?? answer.questionId}>
                <dt className="text-muted">{answer.question}</dt>
                <dd>{answer.answer}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {recurringAnswers.length > 0 && (
        <div data-order-recurring="" className="mt-3 rounded-2xl bg-accent p-3 text-sm">
          <dl className="space-y-1">
            {recurringAnswers.map((answer) => (
              <div
                key={answer.id ?? answer.questionId}
                className="flex flex-wrap justify-between gap-x-4 gap-y-1"
              >
                <dt>{answer.answer}</dt>
                <dd className="font-semibold tabular-nums">
                  {t(answer.recurringInterval === 'year' ? 'perYearPrice' : 'perMonthPrice', {
                    price: euros(answer.recurringPrice),
                  })}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-1 text-xs text-muted">{t('recurringBilled')}</p>
          {Boolean(snapshot.hostingYearly) && (
            <p className="mt-1 text-xs text-muted">{t('annualHostingBilled')}</p>
          )}
        </div>
      )}
      {payments.length > 0 && (
        <>
          <h3 className="mt-8 text-sm font-semibold tracking-wide text-muted uppercase">
            {t('paymentsTitle')}
          </h3>
          <ul className="mt-3 divide-y divide-border rounded-2xl border border-border text-sm">
            {payments.map((payment) => (
              <li key={payment.key} className="flex flex-wrap justify-between gap-2 p-3">
                <span>
                  {payment.label} <span className="text-muted">· {payment.status}</span>
                  {payment.date && <span className="text-muted"> · {payment.date}</span>}
                </span>
                <span className="tabular-nums">{euros(payment.amount)}</span>
                {payment.invoice && (
                  <a
                    href={invoicePdfHref(payment.invoice.id)}
                    download
                    data-invoice-download=""
                    className="basis-full font-medium text-primary underline underline-offset-2 hover:text-foreground"
                  >
                    {t('downloadInvoice', { number: payment.invoice.number })}
                  </a>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {address.length > 0 && (
        <>
          <h3 className="mt-8 text-sm font-semibold tracking-wide text-muted uppercase">
            {t('billingTitle')}
          </h3>
          <address className="mt-3 text-sm leading-relaxed not-italic">
            {address.map((line) => (
              <span key={line} className="block">
                {line}
              </span>
            ))}
          </address>
        </>
      )}
    </section>
  )
}
