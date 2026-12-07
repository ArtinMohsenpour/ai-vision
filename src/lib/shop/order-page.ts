import { imageSources, isPublicMedia } from '@/components/site/media-image'
import { EXTRA_ICONS, type ExtraIcon } from '@/fields/ordering'
import { isVideoMimeType } from '@/lib/media'
import { mediaPath } from '@/lib/media-url'
import type { Service } from '@/payload-types'
import { orderingConfig } from './config'
import type { MaintenanceConfig, OrderingConfig, RecurringPrice, VatRate } from './types'

export type OrderPageExtra = {
  id: string
  title: string
  summary: string
  description: string
  includes: string[]
  price: number
  days: number
  icon: ExtraIcon
  /** Monthly add-on to the basic maintenance plan (0 = none). */
  maintenanceSurcharge: number
  /** The preview on top of the order page: an image, or a short muted video. */
  media: PreviewMedia | null
}

export type PreviewMedia =
  | { kind: 'image'; src: string; srcSet?: string; width?: number; height?: number; alt: string }
  | { kind: 'video'; src: string; type: string; alt: string }

/** An order question as the order page shows it (active questions only). */
export type OrderPageQuestion = {
  id: string
  question: string
  help: string
  isHosting?: boolean
  answers: {
    id: string
    label: string
    description: string
    price: number
    days: number
    recurring: RecurringPrice | null
  }[]
}

/** Display data for the order page. Only active extras; prices are for display only. */
export type OrderPageData = {
  slug: string
  title: string
  base: { name: string; description: string; includes: string[]; price: number; days: number }
  /** Asked first ("Your project"); every one needs an answer before checkout. */
  questions: OrderPageQuestion[]
  extras: OrderPageExtra[]
  vatRate: VatRate
  depositPercent: number
  /** Lowest monthly maintenance price (net, cents), or null when it is by arrangement. */
  maintenancePrice: number | null
  /** Monthly plan prices for the maintenance choice on the order page. */
  maintenance: MaintenanceConfig
  priceNote: string
}

const texts = (rows: { text?: string | null }[] | null | undefined) =>
  (rows ?? []).flatMap((row) => (row.text ? [row.text] : []))

/** Null when the service cannot be ordered online. */
export function orderPageData(
  service: Service,
  settings: { vatRate: VatRate; priceNote: string },
): OrderPageData | null {
  const config = orderingConfig(service)
  if (config.mode !== 'order') return null
  const ordering = service.ordering!
  const active = new Set(config.extras.filter((extra) => extra.active).map((extra) => extra.id))
  const percent = config.depositPercent ?? 0
  return {
    slug: service.slug,
    title: service.title,
    base: {
      name: config.baseName,
      description: ordering.baseDescription ?? '',
      includes: texts(ordering.baseIncludes),
      price: config.basePrice,
      days: config.baseDays,
    },
    questions: config.questions
      .filter((question) => question.active && question.answers.length > 0)
      .map((question) => {
        const row = ordering.questions?.find((entry) => entry.id === question.id)
        return {
          id: question.id,
          question: question.question,
          help: row?.help ?? '',
          ...(question.isHosting ? { isHosting: true } : {}),
          answers: question.answers.map((answer) => ({
            ...answer,
            description: row?.answers?.find((entry) => entry.id === answer.id)?.description ?? '',
          })),
        }
      }),
    extras: (ordering.extras ?? [])
      .filter((extra) => extra.id && active.has(extra.id))
      .map((extra) => {
        const file = isPublicMedia(extra.image) ? extra.image : null
        const video = file && isVideoMimeType(file.mimeType) ? mediaPath(file.url) : null
        return {
          id: extra.id!,
          title: extra.title,
          summary: extra.summary ?? '',
          description: extra.description ?? '',
          includes: texts(extra.includes),
          price: extra.price ?? 0,
          days: extra.days ?? 0,
          icon: (EXTRA_ICONS as readonly string[]).includes(extra.icon ?? '')
            ? (extra.icon as ExtraIcon)
            : 'generic',
          maintenanceSurcharge: config.extras.find((entry) => entry.id === extra.id)?.maintenanceSurcharge ?? 0,
          media: !file
            ? null
            : video
              ? { kind: 'video' as const, src: video, type: file.mimeType!, alt: file.alt ?? '' }
              : {
                  kind: 'image' as const,
                  ...imageSources(file),
                  width: file.width ?? undefined,
                  height: file.height ?? undefined,
                  alt: file.alt ?? '',
                },
        }
      }),
    vatRate: settings.vatRate,
    depositPercent: percent > 0 && percent < 100 ? percent : 0,
    maintenancePrice: maintenancePriceOf(service),
    maintenance: config.maintenance,
    priceNote: settings.priceNote,
  }
}

/** The same data as an ordering configuration, for display totals in the browser. */
export function displayConfig(data: OrderPageData): OrderingConfig {
  return {
    mode: 'order',
    baseName: data.base.name,
    basePrice: data.base.price,
    baseDays: data.base.days,
    depositPercent: data.depositPercent,
    questions: data.questions.map((question) => ({
      id: question.id,
      question: question.question,
      active: true,
      ...(question.isHosting ? { isHosting: true } : {}),
      answers: question.answers.map(({ id, label, price, days, recurring }) => ({
        id,
        label,
        price,
        days,
        recurring,
      })),
    })),
    extras: data.extras.map((extra) => ({
      id: extra.id,
      title: extra.title,
      price: extra.price,
      days: extra.days,
      active: true,
      maintenanceSurcharge: extra.maintenanceSurcharge,
    })),
    maintenance: data.maintenance,
  }
}

/** A service's monthly "maintenance from" price in cents, or null when none is set. */
export function maintenancePriceOf(service: Pick<Service, 'ordering'>): number | null {
  const price = service.ordering?.maintenancePrice
  return typeof price === 'number' && Number.isInteger(price) && price > 0 ? price : null
}
