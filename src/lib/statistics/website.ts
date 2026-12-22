import type { PayloadRequest } from 'payload'
import { z } from 'zod'

import { visitEvents, type VisitEvent } from './visit-events'

const DEFAULT_API_URL = 'https://api.umami.is/v1'
const DEFAULT_DASHBOARD_URL = 'https://cloud.umami.is'
export const RANGES = [7, 30, 90] as const
export type Range = (typeof RANGES)[number]

export const rangeOf = (value: unknown): Range =>
  RANGES.find((days) => String(days) === value) ?? 30

const count = z.coerce.number()
const totals = z.object({ pageviews: count, visitors: count, visits: count })
const statsSchema = totals.extend({ comparison: totals.optional() })
const metricSchema = z.array(z.object({ x: z.string().nullable(), y: count }))

export type Ranking = { name: string; count: number }[]
export type WebsiteStatistics =
  | { status: 'off' }
  | { status: 'unavailable' }
  | {
      status: 'ok'
      visitors: number
      pageviews: number
      previous: { visitors: number; pageviews: number } | null
      pages: Ranking
      sources: Ranking
      events: Record<VisitEvent, number>
    }

/** Where the owner finds the numbers in Umami itself, and what is set up on this server. */
export function umamiConnection() {
  const website = process.env.UMAMI_WEBSITE_ID?.trim()
  const base = (process.env.UMAMI_DASHBOARD_URL?.trim() || DEFAULT_DASHBOARD_URL).replace(/\/$/, '')
  return {
    dashboardUrl: website ? `${base}/websites/${encodeURIComponent(website)}` : base,
    /** Visits are sent to Umami. */
    counting: Boolean(website),
    /** The numbers can be read for the admin page (needs an API key: Umami Cloud Pro). */
    readable: Boolean(website && process.env.UMAMI_API_KEY?.trim()),
  }
}

/** Visitor numbers from Umami, for the admin only. The API key never reaches the browser. */
export async function loadWebsiteStatistics(
  user: PayloadRequest['user'],
  days: Range,
  now = new Date(),
): Promise<WebsiteStatistics> {
  if (user?.collection !== 'users') throw new Error('Statistics are for the admin only.')
  const website = process.env.UMAMI_WEBSITE_ID?.trim()
  const key = process.env.UMAMI_API_KEY?.trim()
  if (!website || !key) return { status: 'off' }

  const base = (process.env.UMAMI_API_URL?.trim() || DEFAULT_API_URL).replace(/\/$/, '')
  const get = async <T>(path: string, schema: z.ZodType<T>, extra: Record<string, string> = {}) => {
    const query = new URLSearchParams({
      startAt: String(now.getTime() - days * 24 * 60 * 60 * 1000),
      endAt: String(now.getTime()),
      ...extra,
    })
    const response = await fetch(
      `${base}/websites/${encodeURIComponent(website)}/${path}?${query}`,
      {
        headers: { Accept: 'application/json', Authorization: `Bearer ${key}` },
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      },
    )
    if (!response.ok) throw new Error(`Umami answered ${response.status} for ${path}`)
    return schema.parse(await response.json())
  }
  const ranking = (type: string, limit: number) =>
    get('metrics', metricSchema, { type, limit: String(limit) })

  try {
    const [stats, pages, sources, events] = await Promise.all([
      get('stats', statsSchema),
      ranking('path', 8),
      ranking('referrer', 8),
      ranking('event', 50),
    ])
    const named = (rows: z.infer<typeof metricSchema>): Ranking =>
      rows.flatMap(({ x, y }) => (x ? [{ name: x, count: y }] : []))
    const byName = new Map(events.map(({ x, y }) => [x, y]))
    return {
      status: 'ok',
      visitors: stats.visitors,
      pageviews: stats.pageviews,
      previous: stats.comparison ?? null,
      pages: named(pages),
      sources: named(sources),
      events: Object.fromEntries(
        visitEvents.map((event) => [event, byName.get(event) ?? 0]),
      ) as Record<VisitEvent, number>,
    }
  } catch (error) {
    console.error(
      'Umami statistics are unavailable:',
      error instanceof Error ? error.message : error,
    )
    return { status: 'unavailable' }
  }
}
