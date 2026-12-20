'use server'

import config from '@payload-config'
import { getPayload } from 'payload'

import { allowAuthRequest } from '@/lib/customer-auth/rate-limit'
import { customerRequest } from '@/lib/customer-auth/request'
import { normalizeEmail } from '@/lib/customer-auth/validation/fields'
import { deferEnquiryDraft } from '@/lib/enquiry-assistant/request'
import { contactEmail, contactTopics } from './contact'

export type ContactState = {
  status?: 'sent' | 'invalid' | 'rateLimited' | 'unavailable'
}

export async function submitEnquiry(locale: string, form: FormData): Promise<ContactState> {
  if (locale !== 'en' && locale !== 'de') return { status: 'invalid' }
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
    message.length > 4000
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
