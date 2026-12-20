import type { Payload, PayloadRequest } from 'payload'

import { localizedPath } from '@/i18n/routing'
import { accountOrigin } from '@/lib/customer-auth/email'
import { escapeHtml } from '@/lib/shop/email'
import { contactEmail, whatsappNumber } from '@/lib/website/contact'
import type { Customer, CustomerMessage } from '@/payload-types'
import { messageParagraphs, safeMessageLink } from './content'

const localeOf = (message: Pick<CustomerMessage, 'locale'>): 'de' | 'en' =>
  message.locale === 'en' ? 'en' : 'de'

/** The site's contact email (footer global) and WhatsApp number, for "how to reach us". */
export async function contactChannels(payload: Payload, locale: 'de' | 'en', req?: PayloadRequest) {
  const footer = await payload
    .findGlobal({
      slug: 'footer',
      locale,
      fallbackLocale: 'de',
      depth: 0,
      overrideAccess: true,
      req,
    })
    .catch(() => null)
  return { email: contactEmail(footer?.contact?.email), whatsapp: whatsappNumber() }
}

/** The portal page of a message, in the message's language. */
export function messageLink(message: Pick<CustomerMessage, 'id' | 'locale'>) {
  return new URL(
    localizedPath(localeOf(message), `/account/messages/${message.id}`),
    accountOrigin(null),
  ).href
}

/**
 * The message as an email to its customer: the full text, the optional link, a link to the
 * message in the portal and how to reach Rheino. Replies go to the site's contact address.
 */
export async function sendMessageEmail(
  payload: Payload,
  message: CustomerMessage,
  customer: Pick<Customer, 'email' | 'firstName'>,
  req?: PayloadRequest,
) {
  const locale = localeOf(message)
  const de = locale === 'de'
  const contact = await contactChannels(payload, locale, req)
  const portal = messageLink(message)
  const contactPage = new URL(localizedPath(locale, '/contact'), accountOrigin(null)).href
  const paragraphs = messageParagraphs(message.body)
  const link = safeMessageLink(message.link?.url)
  const linkLabel = message.link?.label?.trim() || link
  const greeting = de ? `Hallo ${customer.firstName},` : `Hello ${customer.firstName},`
  const view = de ? 'Nachricht in Ihrem Konto ansehen' : 'View the message in your account'
  const reach = [
    de
      ? `Fragen? Schreiben Sie uns über das Kontaktformular (${contactPage})`
      : `Questions? Write to us using the contact form (${contactPage})`,
    contact.email && (de ? `per E-Mail an ${contact.email}` : `by email to ${contact.email}`),
    contact.whatsapp &&
      (de ? `oder per WhatsApp (${contact.whatsapp})` : `or on WhatsApp (${contact.whatsapp})`),
  ].filter(Boolean)
  const reachLine = `${reach.join(de ? ', ' : ', ')}.`
  const reachHtml = [
    de
      ? `Fragen? Schreiben Sie uns über das <a href="${contactPage}">Kontaktformular</a>`
      : `Questions? Write to us using the <a href="${contactPage}">contact form</a>`,
    contact.email &&
      `${de ? 'per E-Mail an' : 'by email to'} <a href="mailto:${escapeHtml(contact.email)}">${escapeHtml(contact.email)}</a>`,
    contact.whatsapp &&
      `${de ? 'oder per WhatsApp' : 'or on WhatsApp'} (<a href="https://wa.me/${contact.whatsapp.slice(1)}">${escapeHtml(contact.whatsapp)}</a>)`,
  ].filter(Boolean)

  const html = [
    `<p>${escapeHtml(greeting)}</p>`,
    ...paragraphs.map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, '<br>')}</p>`),
    link ? `<p><a href="${escapeHtml(link)}">${escapeHtml(linkLabel ?? link)}</a></p>` : '',
    `<p><a href="${portal}">${view}</a></p>`,
    `<p>${reachHtml.join(', ')}.</p>`,
  ].join('')
  const text = [
    greeting,
    ...paragraphs,
    link ? `${linkLabel === link ? link : `${linkLabel}: ${link}`}` : '',
    `${view}: ${portal}`,
    reachLine,
  ]
    .filter(Boolean)
    .join('\n\n')

  await payload.sendEmail({
    to: customer.email,
    ...(contact.email ? { replyTo: contact.email } : {}),
    subject: `Rheino – ${message.subject.replace(/[\r\n]+/g, ' ')}`,
    html,
    text,
  })
}
