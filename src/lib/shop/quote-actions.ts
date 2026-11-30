'use server'

import { getPayload } from 'payload'
import { redirect } from 'next/navigation'

import { isSlug } from '@/fields/slug'
import { localizedPath, type Locale } from '@/i18n/routing'
import { allowAuthRequest } from '@/lib/customer-auth/rate-limit'
import { customerRequest } from '@/lib/customer-auth/request'
import { getCustomerSession } from '@/lib/customer-auth/session'
import { quoteSelectionPath } from '@/lib/pages'
import config from '@/payload.config'
import { parseAnswers } from './pricing'
import { cleanDescription, createQuoteRequest, type QuoteRequestError } from './quote-request'

export type QuoteRequestState = { error?: QuoteRequestError | 'rateLimited' }

/** "Send request" on the quote page. The customer comes from the session, never from the form. */
export async function sendQuoteRequest(
  locale: Locale,
  slug: string,
  _state: QuoteRequestState,
  form: FormData,
): Promise<QuoteRequestState> {
  if (locale !== 'de' && locale !== 'en') return { error: 'unavailable' }
  if (!isSlug(slug)) return { error: 'offerChanged' }
  const origin = await customerRequest()
  if (!origin) return { error: 'unavailable' }
  const answers = parseAnswers(form.get('answers'))
  const session = await getCustomerSession()
  if (!session)
    redirect(
      localizedPath(locale, `/login?next=${encodeURIComponent(quoteSelectionPath(slug, answers))}`),
    )
  const payload = await getPayload({ config })
  if (!(await allowAuthRequest(payload, 'quote-request', origin.requestHeaders, session.user.email)))
    return { error: 'rateLimited' }

  let id: number
  try {
    const result = await createQuoteRequest(payload, {
      customer: session.user,
      locale,
      slug,
      answers,
      description: cleanDescription(form.get('description')),
    })
    if ('error' in result) return { error: result.error }
    id = result.id
  } catch (error) {
    payload.logger.error({ err: error, slug }, 'Quote request could not be saved')
    return { error: 'unavailable' }
  }
  redirect(localizedPath(locale, `/account/requests/${id}?sent=1`))
}
