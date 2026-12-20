import type { Payload } from 'payload'

import { deferEnquiryDraft } from '@/lib/enquiry-assistant/request'
import type { Customer, QuoteRequest } from '@/payload-types'
import { sendQuoteRequestEmail } from './bill-email'
import { orderingConfig } from './config'
import { deferAfterCommit } from './defer'
import { chooseAnswers, unansweredQuestions } from './pricing'
import { cleanDescription, DESCRIPTION_MAX, DESCRIPTION_MIN } from './quote-description'
import { OfferChangedError, type Answers } from './types'

export type QuoteRequestError = 'offerChanged' | 'descriptionLength' | 'unavailable'

export { cleanDescription, DESCRIPTION_MAX, DESCRIPTION_MIN }

type Input = {
  customer: Customer
  locale: 'de' | 'en'
  slug: string
  answers: Answers
  description: string
}

/**
 * Stores a quote request for the customer as the system. The service is read fresh and published
 * (as a visitor could see it); the customer comes from the session, never from the form.
 */
export async function createQuoteRequest(
  payload: Payload,
  input: Input,
): Promise<{ id: number } | { error: QuoteRequestError }> {
  const { docs } = await payload.find({
    collection: 'services',
    where: { and: [{ slug: { equals: input.slug } }, { _status: { equals: 'published' } }] },
    draft: false,
    overrideAccess: false,
    locale: input.locale,
    fallbackLocale: 'de',
    depth: 0,
    limit: 1,
  })
  const service = docs[0]
  if (!service) return { error: 'offerChanged' }
  const config = orderingConfig(service)
  if (config.mode !== 'order' && config.mode !== 'quote') return { error: 'offerChanged' }

  let chosen
  try {
    chosen = chooseAnswers(config, input.answers)
  } catch (error) {
    if (error instanceof OfferChangedError) return { error: 'offerChanged' }
    throw error
  }
  if (unansweredQuestions(config, input.answers).length) return { error: 'offerChanged' }

  const description = cleanDescription(input.description)
  if (description.length < DESCRIPTION_MIN || description.length > DESCRIPTION_MAX)
    return { error: 'descriptionLength' }

  const request = await payload.create({
    collection: 'quote-requests',
    data: {
      customer: input.customer.id,
      status: 'new',
      projectStatus: 'quote_only',
      service: service.id,
      serviceTitle: service.title,
      serviceSlug: service.slug,
      locale: input.locale,
      answers: chosen.map((answer) => ({
        questionId: answer.questionId,
        question: answer.question,
        answerId: answer.answerId,
        answer: answer.label,
      })),
      description,
    },
    overrideAccess: true,
    context: { shopSystem: true },
  })
  await deferAfterCommit(
    () => sendQuoteRequestEmail(payload, request as QuoteRequest, input.customer),
    payload.logger,
  )
  await deferEnquiryDraft(payload, 'quote-requests', request.id)
  return { id: request.id }
}
