import { validateAuthField } from '@/lib/customer-auth/validation/fields'

export const contactTopics = ['project', 'existing', 'other'] as const

export function contactEmail(value: string | null | undefined) {
  const email = value?.trim()
  return email && !validateAuthField('login', 'email', email, '') ? email : undefined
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
