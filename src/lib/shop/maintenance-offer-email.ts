import type { Payload } from 'payload'

import { localizedPath } from '@/i18n/routing'
import { accountOrigin } from '@/lib/customer-auth/email'
import type { MaintenanceEnrollment } from '@/payload-types'
import { escapeHtml } from './email'
import { formatEuros } from './money'
import { standaloneOffer } from './maintenance'

export async function sendMaintenanceOffer(payload: Payload, doc: MaintenanceEnrollment) {
  const offer = standaloneOffer(doc.monthlyNet, doc.vatRate)
  if (!offer || !doc.title) return
  const id = typeof doc.customer === 'object' ? doc.customer.id : doc.customer
  const { email } = await payload.findByID({
    collection: 'customers',
    id,
    overrideAccess: true,
    depth: 0,
    select: { email: true },
  })
  const locale = doc.checkoutLocale === 'en' ? 'en' : 'de'
  const amount = formatEuros(offer.total, locale)
  const subject =
    locale === 'de' ? 'Rheino – Ihr Wartungsangebot' : 'Rheino – Your maintenance offer'
  const prompt =
    locale === 'de'
      ? 'Öffnen Sie Ihr Konto, um das Angebot zu prüfen und die monatliche Zahlung zu bestätigen.'
      : 'Open your account to review the offer and approve the monthly payment.'
  const link = new URL(
    localizedPath(locale, `/account/payments?offer=${doc.id}#maintenance-offer-${doc.id}`),
    accountOrigin(null),
  )
  const plan = `${doc.title} · ${amount} ${locale === 'de' ? 'pro Monat' : 'per month'}`
  const review = locale === 'de' ? 'Wartungsangebot ansehen' : 'Review maintenance offer'
  const details = doc.description?.trim()
  await payload.sendEmail({
    to: email,
    subject,
    text: [plan, details, prompt, link.href].filter(Boolean).join('\n\n'),
    html: `<p><strong>${escapeHtml(plan)}</strong></p>${details ? `<p>${escapeHtml(details).replaceAll('\n', '<br>')}</p>` : ''}<p>${prompt}</p><p><a href="${escapeHtml(link.href)}">${review}</a></p>`,
  })
}
