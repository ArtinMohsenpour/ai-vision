import type { Payload } from 'payload'

import { localizedPath } from '@/i18n/routing'
import { accountOrigin } from '@/lib/customer-auth/email'
import type { Bill, Customer, QuoteRequest } from '@/payload-types'
import { invoiceStatus, invoiceStatusText } from '@/lib/invoices/issue'
import { billCharge, billDiscount } from './bill-pricing'
import { readShopSettings, vatRateOf } from './config'
import { customerAddress, escapeHtml } from './email'
import { billLabels } from './labels'
import { formatEuros } from './money'

/** A short note to the owner for a new quote request (skipped when no owner email is set). */
export async function sendQuoteRequestEmail(
  payload: Payload,
  request: QuoteRequest,
  customer: Pick<Customer, 'firstName' | 'lastName' | 'email'>,
) {
  const { orderNotificationEmail } = await readShopSettings(payload)
  if (!orderNotificationEmail) return
  const number = request.number ?? `#${request.id}`
  const name = `${customer.firstName} ${customer.lastName}`.trim()
  const admin = new URL(`/admin/collections/quote-requests/${request.id}`, accountOrigin(null)).href
  const summary = `${number} · ${request.serviceTitle ?? ''} · ${name} (${customer.email})`
  await payload.sendEmail({
    to: orderNotificationEmail,
    subject: `Rheino – New quote request: ${number}`,
    html: `<p>${escapeHtml(summary)}</p><p><a href="${admin}">Open the request in the admin</a></p>`,
    text: `${summary}\n\n${admin}`,
  })
}

const localeOf = (bill: Bill): 'de' | 'en' => (bill.locale === 'en' ? 'en' : 'de')

/** The bill's lines, VAT and total, named as on the Stripe page, as an HTML list and as text. */
function billItems(bill: Bill, locale: 'de' | 'en') {
  const euros = (cents: number) => formatEuros(cents, locale)
  const vatRate = vatRateOf(String(bill.vatRate ?? 0))
  const labels = billLabels(locale, vatRate)
  const charged = billCharge(
    {
      number: bill.number ?? `#${bill.id}`,
      lines: bill.lines.map((line) => ({ ...line, lineTotal: line.lineTotal ?? 0 })),
      vatRate,
      vat: bill.vat ?? 0,
      total: bill.total ?? 0,
      // Every line of the bill, not the remaining amount a partly paid bill is charged.
      amountPaid: 0,
      balanceDue: bill.total ?? 0,
    },
    labels,
  )
  const discount = billDiscount({ amountPaid: 0, discount: bill.discount }, labels)
  const rows = discount ? [...charged, { name: discount.name, amount: -discount.amount }] : charged
  const total = `${locale === 'de' ? 'Gesamt' : 'Total'}: ${euros(bill.total ?? 0)}`
  const list = rows.map(({ name, amount }) => `<li>${escapeHtml(name)}: ${euros(amount)}</li>`)
  return {
    html: `<ul>${list.join('')}</ul><p>${total}</p>`,
    text: `${rows.map(({ name, amount }) => `${name}: ${euros(amount)}`).join('\n')}\n${total}`,
  }
}

/** "Payment received" to the customer, in the language of the payment (skipped without an address). */
async function sendCustomerMail(payload: Payload, bill: Bill) {
  const to = await customerAddress(payload, bill)
  if (!to) return
  const number = bill.number ?? `#${bill.id}`
  const balance = bill.balanceDue ?? 0
  const locale = localeOf(bill)
  const de = locale === 'de'
  const euros = (cents: number) => formatEuros(cents, locale)
  const link = new URL(localizedPath(locale, `/account/payments/${bill.id}`), accountOrigin(null))
    .href
  const items = billItems(bill, locale)
  const subject = de
    ? `Rheino – Zahlung erhalten (${number})`
    : `Rheino – Payment received (${number})`
  const intro = de
    ? `Vielen Dank! Wir haben Ihre Zahlung für die Zahlungsanforderung ${number} erhalten.`
    : `Thank you! We have received your payment for payment request ${number}.`
  // Money for a cancelled bill is recorded and refunded by the owner (same text as the bill page).
  const cancelled =
    bill.status === 'cancelled'
      ? de
        ? 'Diese Zahlungsanforderung wurde storniert. Wir erstatten Ihnen Ihre Zahlung.'
        : 'This payment request was cancelled. We will refund your payment.'
      : ''
  const invoice = bill.invoiceNumber
    ? `${de ? 'Rechnung Nr.' : 'Invoice no.'} ${bill.invoiceNumber}`
    : ''
  const paid = `${de ? 'Bezahlt' : 'Paid'}: ${euros(bill.amountPaid ?? 0)}`
  const open = balance ? `${de ? 'Noch offen' : 'Still due'}: ${euros(balance)}` : ''
  const view = de ? 'Zahlungsanforderung ansehen' : 'View your payment request'
  const opening = [intro, cancelled].filter(Boolean)
  const paragraphs = [bill.title, invoice].filter(Boolean)
  const amounts = [paid, open].filter(Boolean)
  await payload.sendEmail({
    to,
    subject,
    html: `${opening.map((line) => `<p>${escapeHtml(line)}</p>`).join('')}${paragraphs.map((line) => `<p>${escapeHtml(line)}</p>`).join('')}${items.html}${amounts.map((line) => `<p>${line}</p>`).join('')}<p><a href="${link}">${view}</a></p>`,
    text: `${opening.join('\n')}\n\n${paragraphs.join('\n')}\n\n${items.text}\n\n${amounts.join('\n')}\n\n${link}`,
  })
}

/** A short note to the owner (`orderNotificationEmail`, skipped when none is set). */
async function sendOwnerMail(payload: Payload, bill: Bill) {
  const { orderNotificationEmail } = await readShopSettings(payload)
  if (!orderNotificationEmail) return
  const number = bill.number ?? `#${bill.id}`
  const balance = bill.balanceDue ?? 0
  const admin = new URL(`/admin/collections/bills/${bill.id}`, accountOrigin(null)).href
  const summary = `${number} · ${bill.title} · paid ${formatEuros(bill.amountPaid ?? 0, 'en')}${balance ? ` · balance ${formatEuros(balance, 'en')}` : ''}`
  const items = billItems(bill, 'en')
  // A payment for a cancelled or already paid bill is recorded; the owner refunds it in Stripe.
  const extra = (bill.amountPaid ?? 0) - (bill.total ?? 0)
  const notes = [
    bill.status === 'cancelled' ? 'This bill is cancelled. Refund the payment in Stripe.' : '',
    extra > 0 ? `Paid ${formatEuros(extra, 'en')} more than the total. Refund it in Stripe.` : '',
    // The invoice of each payment, or why there is none.
    ...(await invoiceStatus(payload, { type: 'bill', doc: bill })).map(invoiceStatusText),
  ].filter(Boolean)
  await payload.sendEmail({
    to: orderNotificationEmail,
    subject: `Rheino – Payment received: ${number}`,
    html: `<p>${escapeHtml(summary)}</p>${items.html}${notes.map((note) => `<p>${escapeHtml(note)}</p>`).join('')}<p><a href="${admin}">Open the bill in the admin</a></p>`,
    text: `${summary}\n\n${items.text}${notes.length ? `\n\n${notes.join('\n')}` : ''}\n\n${admin}`,
  })
}

/**
 * "Payment received" to the customer and a short note to the owner. The two are sent
 * independently: one failing (logged) never stops the other. The bill is a payment request
 * ("Zahlungsanforderung"), never an invoice; only the number of the real invoice is called one.
 */
export async function sendBillPaymentEmails(payload: Payload, bill: Bill) {
  const number = bill.number ?? `#${bill.id}`
  const [customer, owner] = await Promise.allSettled([
    sendCustomerMail(payload, bill),
    sendOwnerMail(payload, bill),
  ])
  if (customer.status === 'rejected')
    payload.logger.error(
      { err: customer.reason },
      `Could not send the "Payment received" email for bill ${number} to the customer`,
    )
  if (owner.status === 'rejected')
    payload.logger.error(
      { err: owner.reason },
      `Could not send the "Payment received" email for bill ${number} to the owner`,
    )
}
