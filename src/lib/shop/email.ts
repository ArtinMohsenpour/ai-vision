import type { Payload } from 'payload'

import { localizedPath } from '@/i18n/routing'
import { invoiceStatus, invoiceStatusText } from '@/lib/invoices/issue'
import { accountOrigin } from '@/lib/customer-auth/email'
import type { Order } from '@/payload-types'
import { readShopSettings } from './config'
import { maintenanceOffer, projectBillingName } from './maintenance'
import { formatEuros } from './money'

export const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!,
  )

const localeOf = (order: Order): 'de' | 'en' => (order.locale === 'en' ? 'en' : 'de')

/** The email address of an order's or bill's customer, or null when it cannot be found. */
export async function customerAddress(payload: Payload, record: Pick<Order, 'customer'>) {
  if (typeof record.customer === 'object' && record.customer?.email) return record.customer.email
  const id = typeof record.customer === 'object' ? record.customer?.id : record.customer
  if (!id) return null
  const customer = await payload
    .findByID({
      collection: 'customers',
      id,
      depth: 0,
      overrideAccess: true,
      select: { email: true },
    })
    .catch(() => null)
  return customer?.email ?? null
}

function orderLink(order: Order) {
  return new URL(localizedPath(localeOf(order), `/account/orders/${order.id}`), accountOrigin(null))
    .href
}

function lineItems(order: Order) {
  const locale = localeOf(order)
  const euros = (cents: number | null | undefined) => formatEuros(cents ?? 0, locale)
  const rows = [
    [order.snapshot.baseName ?? order.snapshot.serviceTitle ?? '', order.snapshot.basePrice],
    // Answers with a one-off price are part of the order, like extras.
    ...(order.snapshot.answers ?? [])
      .filter((answer) => (answer.price ?? 0) > 0)
      .map((answer) => [`+ ${answer.answer ?? ''}`, answer.price] as const),
    ...(order.snapshot.extras ?? []).map(
      (extra) => [`+ ${extra.title ?? ''}`, extra.price] as const,
    ),
    // The discount code comes off the net subtotal (negative amount).
    ...((order.snapshot.discount?.amount ?? 0) > 0
      ? [
          [
            `${locale === 'de' ? 'Rabatt' : 'Discount'} ${order.snapshot.discount?.code ?? ''} (−${order.snapshot.discount?.percent ?? 0} %)`,
            -(order.snapshot.discount?.amount ?? 0),
          ] as const,
        ]
      : []),
  ] as const
  const list = rows
    .map(([name, price]) => `<li>${escapeHtml(String(name))}: ${euros(price as number)}</li>`)
    .join('')
  const text = rows.map(([name, price]) => `${name}: ${euros(price as number)}`).join('\n')
  return { list: `<ul>${list}</ul>`, text }
}

/**
 * The customer's answers to the order questions, one line each. Recurring prices (hosting) are
 * named with their interval and marked as billed after launch.
 */
function answerLines(order: Order, locale: 'de' | 'en') {
  const de = locale === 'de'
  return (order.snapshot.answers ?? []).map((answer) => {
    const line = `${answer.question ?? ''}: ${answer.answer ?? ''}`
    if (!answer.recurringPrice) return line
    const price = formatEuros(answer.recurringPrice, locale)
    const per =
      answer.recurringInterval === 'year' ? (de ? 'Jahr' : 'year') : de ? 'Monat' : 'month'
    return de
      ? `${line}, ${price} / ${per} (wird nach dem Start abgerechnet, nicht mit dieser Bestellung)`
      : `${line}, ${price} / ${per} (billed after launch, not part of this order)`
  })
}

/** The answers as an HTML list and as text, or empty strings when there are none. */
function answersBlock(order: Order, locale: 'de' | 'en') {
  const lines = answerLines(order, locale)
  if (!lines.length) return { html: '', text: '' }
  const title = locale === 'de' ? 'Ihre Angaben' : 'Your answers'
  return {
    html: `<p>${title}:</p><ul>${lines.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>`,
    text: `${title}:\n${lines.map((line) => `- ${line}`).join('\n')}`,
  }
}

/** The maintenance plan chosen with the order (billed after launch), or '' when none. */
function maintenanceLine(order: Order, locale: 'de' | 'en') {
  const offer = maintenanceOffer(order)
  if (!offer) return ''
  const de = locale === 'de'
  const name = projectBillingName(offer, locale)
  const price = formatEuros(offer.total, locale)
  if (order.maintenanceBilling?.authorizedAt && order.maintenanceBilling.status === 'authorized') {
    return de
      ? `${name} für ${price} pro Monat. Die automatische Abrechnung beginnt nach Projektübergabe und vollständiger Zahlung.`
      : `${name} at ${price} per month. Automatic billing starts once the project is delivered and paid in full.`
  }
  return de
    ? `${name} für ${price} pro Monat. Sie können die automatische Zahlung nach Lieferung und vollständiger Zahlung in Ihrem Konto aktivieren.`
    : `${name} at ${price} per month. You can activate automatic payments in your account once the project is delivered and paid in full.`
}

/** "Payment received" to the customer and a short note to the owner. */
export async function sendPaymentEmails(payload: Payload, order: Order) {
  const locale = localeOf(order)
  const de = locale === 'de'
  const euros = (cents: number | null | undefined) => formatEuros(cents ?? 0, locale)
  const number = order.number ?? `#${order.id}`
  const link = orderLink(order)
  const items = lineItems(order)
  const balance = order.balanceDue ?? 0

  const to = await customerAddress(payload, order)
  if (to) {
    const subject = de
      ? `Rheino – Zahlung erhalten (${number})`
      : `Rheino – Payment received (${number})`
    const intro = de
      ? `Vielen Dank! Wir haben Ihre Zahlung für die Bestellung ${number} erhalten.`
      : `Thank you! We have received your payment for order ${number}.`
    const paid = de ? `Bezahlt: ${euros(order.amountPaid)}` : `Paid: ${euros(order.amountPaid)}`
    const open = balance
      ? de
        ? `Offener Restbetrag: ${euros(balance)}. Wir melden uns, wenn er fällig wird.`
        : `Remaining balance: ${euros(balance)}. We'll let you know when it is due.`
      : ''
    const view = de ? 'Bestellung ansehen' : 'View your order'
    const care = maintenanceLine(order, locale)
    const answers = answersBlock(order, locale)
    await payload.sendEmail({
      to,
      subject,
      html: `<p>${intro}</p>${items.list}<p>${paid}</p>${open ? `<p>${open}</p>` : ''}${answers.html}${care ? `<p>${escapeHtml(care)}</p>` : ''}<p><a href="${link}">${view}</a></p>`,
      text: `${intro}\n\n${items.text}\n\n${paid}\n${open}${answers.text ? `\n\n${answers.text}` : ''}${care ? `\n${care}` : ''}\n\n${link}`,
    })
  }

  const { orderNotificationEmail } = await readShopSettings(payload)
  if (orderNotificationEmail) {
    const admin = new URL(`/admin/collections/orders/${order.id}`, accountOrigin(null)).href
    const summary = `${number} · ${order.snapshot.serviceTitle ?? ''} · paid ${formatEuros(order.amountPaid ?? 0, 'en')}${balance ? ` · balance ${formatEuros(balance, 'en')}` : ''}`
    const care = maintenanceLine(order, 'en')
    const answers = answersBlock(order, 'en')
    // The invoice of each payment, or why there is none.
    const invoices = (await invoiceStatus(payload, { type: 'order', doc: order })).map(
      invoiceStatusText,
    )
    await payload.sendEmail({
      to: orderNotificationEmail,
      subject: `Rheino – Payment received: ${number}`,
      html: `<p>${escapeHtml(summary)}</p>${items.list}${answers.html}${care ? `<p>${escapeHtml(care)}</p>` : ''}${invoices.map((line) => `<p>${escapeHtml(line)}</p>`).join('')}<p><a href="${admin}">Open the order in the admin</a></p>`,
      text: `${summary}\n\n${items.text}${answers.text ? `\n\n${answers.text}` : ''}${care ? `\n${care}` : ''}${invoices.length ? `\n\n${invoices.join('\n')}` : ''}\n\n${admin}`,
    })
  }
}

/** Sent once when the owner turns on "Request remaining balance". */
export async function sendBalanceRequestEmail(payload: Payload, order: Order) {
  const to = await customerAddress(payload, order)
  if (!to) return
  const de = localeOf(order) === 'de'
  const number = order.number ?? `#${order.id}`
  const amount = formatEuros(order.balanceDue ?? 0, localeOf(order))
  const link = orderLink(order)
  const subject = de
    ? `Rheino – Restbetrag fällig (${number})`
    : `Rheino – Remaining balance due (${number})`
  const body = de
    ? `Der Restbetrag von ${amount} für Ihre Bestellung ${number} ist jetzt fällig. Sie können ihn in Ihrem Konto sicher über Stripe bezahlen.`
    : `The remaining balance of ${amount} for your order ${number} is now due. You can pay it securely through Stripe in your account.`
  const action = de ? 'Restbetrag bezahlen' : 'Pay the remaining balance'
  await payload.sendEmail({
    to,
    subject,
    html: `<p>${body}</p><p><a href="${link}">${action}</a></p>`,
    text: `${body}\n\n${link}`,
  })
}
