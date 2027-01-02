import type { Payload } from 'payload'

import { localizedPath } from '@/i18n/routing'
import { accountOrigin } from '@/lib/customer-auth/email'
import type { ProductSubscription } from '@/payload-types'
import { readShopSettings } from './config'
import { customerAddress, escapeHtml } from './email'
import { standaloneOffer } from './maintenance'
import { formatEuros } from './money'

/* Emails about product subscriptions. Stripe sends its own receipts and invoices. */

const paragraphs = (lines: string[]) => ({
  text: lines.join('\n\n'),
  html: lines.map((line) => `<p>${escapeHtml(line).replaceAll('\n', '<br>')}</p>`).join(''),
})

const localeOf = (record: ProductSubscription) => (record.checkoutLocale === 'en' ? 'en' : 'de')

const dateIn = (locale: 'de' | 'en', date: string | Date) =>
  new Intl.DateTimeFormat(locale === 'de' ? 'de-DE' : 'en-GB', {
    dateStyle: 'long',
    timeZone: 'Europe/Berlin',
  }).format(new Date(date))

/** "Brillen-Anprobe · Bis 20 Brillen: 10 € pro Monat" */
function packageLine(record: ProductSubscription, locale: 'de' | 'en') {
  const offer = standaloneOffer(record.monthlyNet, record.vatRate)
  const price = formatEuros(offer?.total ?? record.monthlyNet, locale)
  return `${record.title} · ${record.packageName}: ${price} ${locale === 'de' ? 'pro Monat' : 'per month'}`
}

async function toCustomer(
  payload: Payload,
  record: ProductSubscription,
  subject: string,
  lines: string[],
) {
  const to = await customerAddress(payload, record)
  if (!to) return
  const locale = localeOf(record)
  const link = new URL(localizedPath(locale, '/account/products'), accountOrigin(null)).href
  const view = locale === 'de' ? 'Meine Produkte öffnen' : 'Open my products'
  const body = paragraphs(lines)
  await payload.sendEmail({
    to,
    subject: `Rheino – ${subject}`,
    text: `${body.text}\n\n${link}`,
    html: `${body.html}<p><a href="${escapeHtml(link)}">${view}</a></p>`,
  })
}

async function toOwner(
  payload: Payload,
  record: ProductSubscription,
  subject: string,
  lines: string[],
) {
  const { orderNotificationEmail } = await readShopSettings(payload)
  if (!orderNotificationEmail) return
  const customer = await customerAddress(payload, record)
  const link = new URL(
    `/admin/collections/product-subscriptions/${record.id}`,
    accountOrigin(null),
  ).href
  const body = paragraphs([packageLine(record, 'en'), `Customer: ${customer ?? 'unknown'}`, ...lines])
  await payload.sendEmail({
    to: orderNotificationEmail,
    subject: `Rheino – ${subject}: ${record.title}`,
    text: `${body.text}\n\n${link}`,
    html: `${body.html}<p><a href="${escapeHtml(link)}">Open the subscription in the admin</a></p>`,
  })
}

const freeMonths = (months: number, locale: 'de' | 'en') =>
  locale === 'de'
    ? months === 1
      ? 'Der erste Monat ist kostenlos.'
      : `Die ersten ${months} Monate sind kostenlos.`
    : months === 1
      ? 'The first month is free.'
      : `The first ${months} months are free.`

/** Stripe confirmed the order: thanks and next steps to the customer, a note to the owner. */
export async function sendProductOrdered(payload: Payload, record: ProductSubscription) {
  const locale = localeOf(record)
  const de = locale === 'de'
  const months = record.trialMonths ?? 0
  const productId = typeof record.product === 'object' ? record.product?.id : record.product
  const product = productId
    ? await payload.findByID({
        collection: 'products',
        id: productId,
        locale,
        fallbackLocale: 'de',
        depth: 0,
        overrideAccess: true,
        disableErrors: true,
      })
    : null
  const renews = record.maintenanceBilling?.renewsAt
  const trial = months
    ? [
        record.needsSetup
          ? `${freeMonths(months, locale)} ${de ? 'Die kostenlose Zeit beginnt, sobald wir alles für Sie eingerichtet haben. Vorher zahlen Sie nichts.' : 'The free time starts once we have set everything up for you. You pay nothing before that.'}`
          : `${freeMonths(months, locale)}${renews ? (de ? ` Die erste Abbuchung ist am ${dateIn(locale, renews)}.` : ` The first payment is on ${dateIn(locale, renews)}.`) : ''}`,
        de
          ? 'Sie können jederzeit in Ihrem Konto kündigen. Tun Sie das vor dem Ende der kostenlosen Zeit, zahlen Sie nichts.'
          : 'You can cancel in your account at any time. If you do so before the free time ends, you pay nothing.',
      ]
    : []
  await toCustomer(payload, record, de ? `Ihre Bestellung: ${record.title}` : `Your order: ${record.title}`, [
    de ? 'Vielen Dank für Ihre Bestellung!' : 'Thank you for your order!',
    packageLine(record, locale),
    ...trial,
    ...(product?.ordering?.nextSteps?.trim() ? [product.ordering.nextSteps.trim()] : []),
  ])
  await toOwner(payload, record, 'New product order', [
    ...(months ? [`Free months: ${months}`] : []),
    ...(record.needsSetup
      ? [
          months
            ? 'Set it up, then press "Ready" on the subscription. The free months start then.'
            : 'This customer had their free months before and has already paid. Set it up soon, then press "Ready" on the subscription.',
        ]
      : []),
  ])
}

/** The owner pressed "Ready". */
export async function sendProductReady(payload: Payload, record: ProductSubscription) {
  const locale = localeOf(record)
  const de = locale === 'de'
  const { status, renewsAt } = record.maintenanceBilling ?? {}
  await toCustomer(payload, record, de ? `${record.title} ist startklar` : `${record.title} is ready`, [
    de
      ? `Wir haben alles eingerichtet: ${record.title} funktioniert jetzt bei Ihnen.`
      : `Everything is set up: ${record.title} now works for you.`,
    ...(status === 'trialing' && renewsAt
      ? [
          de
            ? `Bis zum ${dateIn(locale, renewsAt)} ist es kostenlos. Danach gilt: ${packageLine(record, locale)}.`
            : `It is free until ${dateIn(locale, renewsAt)}. After that: ${packageLine(record, locale)}.`,
        ]
      : []),
  ])
}

/** About three days before the first payment. */
export async function sendTrialEnding(payload: Payload, record: ProductSubscription, ends: Date) {
  const locale = localeOf(record)
  const de = locale === 'de'
  const date = dateIn(locale, ends)
  await toCustomer(
    payload,
    record,
    de ? `Ihre kostenlose Zeit endet am ${date}` : `Your free time ends on ${date}`,
    [
      de
        ? `Ihre kostenlose Zeit mit ${record.title} endet am ${date}. Danach bucht Stripe automatisch ab: ${packageLine(record, locale)}.`
        : `Your free time with ${record.title} ends on ${date}. After that Stripe collects automatically: ${packageLine(record, locale)}.`,
      de
        ? 'Wenn Sie nicht weitermachen möchten, kündigen Sie vorher in Ihrem Konto. Dann zahlen Sie nichts.'
        : 'If you do not want to continue, cancel in your account before then and you pay nothing.',
    ],
  )
}

/** The free months would have ended although nothing works for the customer yet. */
export const sendSetupWaiting = (payload: Payload, record: ProductSubscription) =>
  toOwner(payload, record, 'Still to be set up', [
    'The free time was about to end, but the subscription is not marked as ready. It was extended by one month, so the customer pays nothing yet.',
    'Set it up, then press "Ready".',
  ])

/** The customer chose another package. */
export const sendPackageChanged = (payload: Payload, record: ProductSubscription, before: string) =>
  toOwner(payload, record, 'Package changed', [`Before: ${before}`])
