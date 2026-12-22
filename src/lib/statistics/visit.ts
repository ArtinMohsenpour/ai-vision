import { isIP } from 'node:net'
import { z } from 'zod'

import { trustedClientIp } from '@/lib/customer-auth/rate-limit'
import { visitEvents } from './visit-events'

const DEFAULT_COLLECT_URL = 'https://gateway.umami.is/api/send'
/** The customer portal and pages opened from email links: page views there are never recorded. */
const PRIVATE_PATH = /^\/(?:en\/)?(?:account|reset-password|verify-email)(?:\/|$)/
/** The admin's live preview: nothing is recorded. */
const PREVIEW_PATH = /^\/(?:en\/)?preview(?:\/|$)/
const UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']

/** What the browser sends to /api/visit. Unknown fields are dropped. */
export const visitSchema = z.object({
  path: z
    .string()
    .max(500)
    .regex(/^\/(?!\/)[^\s?#]*$/),
  query: z.string().max(500).optional(),
  referrer: z.string().max(2000).optional(),
  event: z.enum(visitEvents).optional(),
})
export type Visit = z.infer<typeof visitSchema>

/** Statistics are off until the website ID is set. */
export const visitsEnabled = () => Boolean(process.env.UMAMI_WEBSITE_ID?.trim())

/** The network part only: 203.0.113.0 or 2001:db8:1::. Enough for the country, not for a person. */
export function shortenIp(value: string | null | undefined): string | undefined {
  const ip = value?.trim().replace(/^::ffff:(?=\d+\.)/i, '') ?? ''
  if (isIP(ip) === 4) return ip.replace(/\d+$/, '0')
  if (isIP(ip) !== 6) return undefined
  const [head] = ip.split('::')
  const groups = [...head.split(':').filter(Boolean), '0', '0', '0'].slice(0, 3)
  return `${groups.join(':')}::`
}

/** The visitor asked not to be tracked (browser setting, sent as a request header). */
const objects = (headers: Headers) => headers.get('dnt') === '1' || headers.get('sec-gpc') === '1'

/**
 * The message for Umami, or null when nothing may be recorded. Only this leaves our server: page
 * path, campaign tags, the referring site (never its full address), event name, the browser's
 * user agent and a shortened IP address. No cookie, screen size, language or customer data.
 */
export function umamiMessage(visit: Visit, headers: Headers, siteUrl: string) {
  const website = process.env.UMAMI_WEBSITE_ID?.trim()
  const userAgent = headers.get('user-agent')
  if (!website || !userAgent || objects(headers) || PREVIEW_PATH.test(visit.path)) return null

  const isPrivate = PRIVATE_PATH.test(visit.path)
  if (isPrivate && !visit.event) return null

  const site = new URL(siteUrl)
  const given = new URLSearchParams(visit.query)
  const campaign = new URLSearchParams()
  for (const key of UTM) {
    const value = given.get(key)
    if (value) campaign.set(key, value.slice(0, 100))
  }
  // An event on a portal page (a sent quote request) keeps no record number.
  const path = isPrivate ? '/account' : visit.path
  const query = isPrivate ? '' : campaign.toString()

  let referrer: string | undefined
  if (visit.referrer && URL.canParse(visit.referrer)) {
    const from = new URL(visit.referrer)
    if (/^https?:$/.test(from.protocol) && from.hostname !== site.hostname)
      referrer = `${from.origin}/`
  }
  // The address is only a statistic here, so an unverified proxy header is good enough.
  const ip = shortenIp(
    trustedClientIp(headers) ??
      headers.get('x-real-ip') ??
      headers.get('x-forwarded-for')?.split(',')[0],
  )

  return {
    type: 'event' as const,
    payload: {
      website,
      hostname: site.hostname,
      url: query ? `${path}?${query}` : path,
      ...(referrer ? { referrer } : {}),
      ...(visit.event ? { name: visit.event } : {}),
      ...(ip ? { ip } : {}),
      userAgent,
    },
  }
}

export type UmamiMessage = NonNullable<ReturnType<typeof umamiMessage>>

/** Sends one message to Umami. Statistics never break the website: the caller logs failures. */
export async function sendToUmami(message: UmamiMessage): Promise<void> {
  const response = await fetch(process.env.UMAMI_COLLECT_URL?.trim() || DEFAULT_COLLECT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': message.payload.userAgent },
    body: JSON.stringify(message),
    cache: 'no-store',
    signal: AbortSignal.timeout(5000),
  })
  if (!response.ok) throw new Error(`Umami answered ${response.status}`)
}
