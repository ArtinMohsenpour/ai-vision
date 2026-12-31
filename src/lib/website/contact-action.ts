'use server'

import config from '@payload-config'
import { getPayload } from 'payload'

import { allowAuthRequest, takeRateLimit } from '@/lib/customer-auth/rate-limit'
import { customerRequest } from '@/lib/customer-auth/request'
import { normalizeEmail } from '@/lib/customer-auth/validation/fields'
import { deferEnquiryDraft } from '@/lib/enquiry-assistant/request'
import { contactEmail, contactTopics } from './contact'

export type ContactState = {
  status?: 'sent' | 'invalid' | 'rateLimited' | 'unavailable'
}

/** Line breaks and hidden characters have no place in a name, and could fake one in the CMS. */
const HIDDEN = /[\p{Cc}\p{Cs}\p{Bidi_Control}]/u
/** The message may have line breaks and tabs. */
const HIDDEN_IN_TEXT = /(?![\n\r\t])[\p{Cc}\p{Cs}\p{Bidi_Control}]/u

export async function submitEnquiry(locale: string, form: FormData): Promise<ContactState> {
  if ((locale !== 'en' && locale !== 'de') || !(form instanceof FormData))
    return { status: 'invalid' }
  const read = (field: string) => {
    const value = form.get(field)
    return typeof value === 'string' ? value.trim() : ''
  }
  const name = read('name')
  const email = contactEmail(read('email'))
  const company = read('company')
  const message = read('message')
  const topic = contactTopics.find((option) => option === read('topic'))
  if (
    !name ||
    name.length > 100 ||
    !email ||
    company.length > 120 ||
    !topic ||
    message.length < 10 ||
    message.length > 4000 ||
    HIDDEN.test(name) ||
    HIDDEN.test(company) ||
    HIDDEN_IN_TEXT.test(message)
  )
    return { status: 'invalid' }

  if (read('website')) return { status: 'sent' }

  try {
    const request = await customerRequest()
    if (!request) return { status: 'unavailable' }
    const payload = await getPayload({ config })
    if (
      !(await allowAuthRequest(payload, 'contact', request.requestHeaders, normalizeEmail(email)))
    )
      return { status: 'rateLimited' }

    // The same text again within ten minutes is a second click, not a second enquiry.
    const same = `contact-same:${normalizeEmail(email)}:${topic}:${message}`
    if (!(await takeRateLimit(payload, same, 1, 600))) return { status: 'sent' }

    const submission = await payload.create({
      collection: 'form-submissions',
      data: { name, email, company, topic, message, locale, status: 'new' },
      overrideAccess: true,
    })
    await deferEnquiryDraft(payload, 'form-submissions', submission.id)
    return { status: 'sent' }
  } catch {
    console.error('Could not save contact form submission')
    return { status: 'unavailable' }
  }
}
