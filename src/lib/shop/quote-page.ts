import type { Service } from '@/payload-types'
import { orderingConfig } from './config'
import type { OrderPageQuestion } from './order-page'

/** Display data for the quote form (`/services/<slug>/quote`). */
export type QuotePageData = {
  slug: string
  title: string
  /** The active questions; prices, days and recurring prices are left out (Rheino prices the quote). */
  questions: OrderPageQuestion[]
  /** The service can be ordered online right now, so the page offers the switch to the order page. */
  canOrder: boolean
}

/** Null when the service sells nothing (ordering mode `off` or incomplete). */
export function quotePageData(
  service: Service,
  settings: { orderingEnabled: boolean },
): QuotePageData | null {
  const config = orderingConfig(service)
  if (config.mode !== 'order' && config.mode !== 'quote') return null
  const rows = service.ordering?.questions ?? []
  return {
    slug: service.slug,
    title: service.title,
    questions: config.questions
      .filter((question) => question.active && question.answers.length > 0)
      .map((question) => {
        const row = rows.find((entry) => entry.id === question.id)
        return {
          id: question.id,
          question: question.question,
          help: row?.help ?? '',
          answers: question.answers.map((answer) => ({
            id: answer.id,
            label: answer.label,
            description: row?.answers?.find((entry) => entry.id === answer.id)?.description ?? '',
            price: 0,
            days: 0,
            recurring: null,
          })),
        }
      }),
    canOrder: config.mode === 'order' && settings.orderingEnabled,
  }
}
