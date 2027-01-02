import { validateAuthField } from '@/lib/customer-auth/validation/fields'

export const contactTopics = ['project', 'product', 'existing', 'other'] as const

export function contactEmail(value: string | null | undefined) {
  const email = value?.trim()
  return email && !validateAuthField('login', 'email', email, '') ? email : undefined
}

/** The site's WhatsApp number (`CONTACT_WHATSAPP_NUMBER`, E.164 like +4915112345678), or undefined. */
export function whatsappNumber() {
  const number = process.env.CONTACT_WHATSAPP_NUMBER?.trim()
  return number && /^\+[1-9]\d{6,14}$/.test(number) ? number : undefined
}

/** The site's Telegram username (`CONTACT_TELEGRAM_USERNAME`, with or without @), or undefined. */
export function telegramUsername() {
  const name = process.env.CONTACT_TELEGRAM_USERNAME?.trim().replace(/^@/, '')
  return name && /^[a-z]\w{4,31}$/i.test(name) ? name : undefined
}

export function enquiryReplySubject(locale: string) {
  return locale === 'de' ? 'Rheino · Ihre Anfrage' : 'Rheino · Your enquiry'
}

export function telephoneHref(value: string | null | undefined) {
  const number = value
    ?.trim()
    .replace(/^(\+\d{1,3})\s*\(0\)/, '$1')
    .replace(/[\s()./-]/g, '')
  return number && /^\+?\d{7,15}$/.test(number) ? `tel:${number}` : undefined
}
