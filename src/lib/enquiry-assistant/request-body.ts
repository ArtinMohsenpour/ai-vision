import type { FormSubmission, QuoteRequest } from '@/payload-types'
import type { EnquiryCollection } from './types'

/**
 * What n8n receives about an enquiry: its text and context only. Never the sender's name, email
 * address, company, customer or IP, and emails and phone numbers inside the text are masked.
 */
export type DraftRequestBody = {
  collection: EnquiryCollection
  id: number
  requestId: string
  locale: 'de' | 'en'
  topic?: string
  message?: string
  serviceTitle?: string
  description?: string
  answers?: { question: string; answer: string }[]
}

const EMAIL = /[^\s@<>()[\]"',;:]+@[^\s@<>()[\]"',;:]+\.[a-z]{2,}/gi
// German and international numbers start with +, 0 or (0; dates and postcodes don't.
const PHONE = /(?:\+\d|\(0|\b0)[\d ()/.-]{5,}\d/g
const DOTTED_DATE = /^\d{1,2}\.\d{1,2}\.\d{2,4}$/

export function maskContactDetails(text: string): string {
  return text.replace(EMAIL, '[email]').replace(PHONE, (match) => {
    const digits = match.replace(/\D/g, '').length
    return digits >= 7 && !DOTTED_DATE.test(match) ? '[phone]' : match
  })
}

export function buildDraftRequest(
  doc: FormSubmission | QuoteRequest,
  collection: EnquiryCollection,
  requestId: string,
): DraftRequestBody {
  const base = { collection, id: doc.id, requestId, locale: doc.locale === 'en' ? 'en' : 'de' } as const
  if (collection === 'form-submissions') {
    const submission = doc as FormSubmission
    return {
      ...base,
      topic: submission.topic,
      ...(submission.productTitle ? { serviceTitle: submission.productTitle } : {}),
      message: maskContactDetails(submission.message),
    }
  }
  const quote = doc as QuoteRequest
  return {
    ...base,
    serviceTitle: quote.serviceTitle ?? undefined,
    description: maskContactDetails(quote.description ?? ''),
    answers: (quote.answers ?? []).map((row) => ({
      question: row.question ?? '',
      answer: maskContactDetails(row.answer ?? ''),
    })),
  }
}
