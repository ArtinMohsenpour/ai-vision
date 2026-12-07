import type { Payload } from 'payload'

import type { Service } from '@/payload-types'
import type { OrderingConfig, QuestionConfig, VatRate } from './types'

const OFF: OrderingConfig = {
  mode: 'off',
  baseName: '',
  basePrice: 0,
  baseDays: 0,
  depositPercent: null,
  questions: [],
  extras: [],
  maintenance: { basic: null, plus: null, plusHours: null },
}

const cents = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null

/** Maintenance prices also apply to quote services, so they are read for every mode. */
function maintenanceConfig(service: Pick<Service, 'ordering'>): OrderingConfig['maintenance'] {
  const ordering = service.ordering
  const hours = ordering?.maintenancePlusHours
  return {
    basic: cents(ordering?.maintenancePrice),
    plus: cents(ordering?.maintenancePlusPrice) ? 20_000 : null,
    plusHours: typeof hours === 'number' && hours >= 0 ? hours : null,
  }
}

/**
 * Order questions with their answers; rows without an ID or text are skipped, and so are
 * questions without a usable answer (nobody could answer them, so checkout would never pass).
 */
function questionsConfig(service: Pick<Service, 'ordering'>): QuestionConfig[] {
  return (service.ordering?.questions ?? []).flatMap((row) =>
    row.id && row.question
      ? [
          {
            id: row.id,
            question: row.question,
            active: row.active !== false,
            ...(row.isHosting ? { isHosting: true } : {}),
            answers: (row.answers ?? []).flatMap((answer) => {
              if (!answer.id || !answer.label) return []
              const recurring = cents(answer.recurringPrice)
              return [
                {
                  id: answer.id,
                  label: answer.label,
                  price: cents(answer.price) ?? 0,
                  days: typeof answer.days === 'number' && answer.days > 0 ? answer.days : 0,
                  recurring: recurring
                    ? {
                        amount: recurring,
                        interval: answer.interval === 'year' ? ('year' as const) : ('month' as const),
                      }
                    : null,
                },
              ]
            }),
          },
        ].filter((question) => question.answers.length > 0)
      : [],
  )
}

/** The ordering settings of a service document. Incomplete online ordering counts as off. */
export function orderingConfig(service: Pick<Service, 'ordering'>): OrderingConfig {
  const ordering = service.ordering
  if (!ordering?.mode || ordering.mode === 'off') return OFF
  if (ordering.mode === 'quote')
    return {
      ...OFF,
      mode: 'quote',
      questions: questionsConfig(service),
      maintenance: maintenanceConfig(service),
    }
  const { baseName, basePrice, baseDays } = ordering
  if (!baseName || typeof basePrice !== 'number' || typeof baseDays !== 'number') return OFF
  return {
    mode: 'order',
    baseName,
    basePrice,
    baseDays,
    depositPercent: ordering.depositPercent ?? null,
    questions: questionsConfig(service),
    maintenance: maintenanceConfig(service),
    extras: (ordering.extras ?? []).flatMap((extra) =>
      extra.id && typeof extra.price === 'number'
        ? [
            {
              id: extra.id,
              title: extra.title,
              price: extra.price,
              days: extra.days ?? 0,
              active: extra.active !== false,
              maintenanceSurcharge: cents(extra.maintenanceSurcharge) ?? 0,
            },
          ]
        : [],
    ),
  }
}

export const vatRateOf = (value: unknown): VatRate => (value === '19' ? 19 : 0)

/** Uncached shop settings for checkout and webhooks (system reads, including private fields). */
export async function readShopSettings(payload: Payload) {
  const settings = await payload.findGlobal({ slug: 'shop-settings', depth: 0 })
  return {
    vatRate: vatRateOf(settings.vatRate),
    orderingEnabled: settings.orderingEnabled === true,
    orderNotificationEmail: settings.orderNotificationEmail || null,
  }
}
