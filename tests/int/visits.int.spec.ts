// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { shortenIp, umamiMessage, visitSchema } from '@/lib/statistics/visit'
import { loadWebsiteStatistics, rangeOf, umamiConnection } from '@/lib/statistics/website'
import type { User } from '@/payload-types'

const SITE = 'https://rheino.test'
const headers = (extra: Record<string, string> = {}) =>
  new Headers({ 'user-agent': 'Test browser', 'x-real-ip': '203.0.113.77', ...extra })
const message = (visit: Parameters<typeof umamiMessage>[0], extra?: Record<string, string>) =>
  umamiMessage(visit, headers(extra), SITE)

beforeEach(() => {
  vi.stubEnv('UMAMI_WEBSITE_ID', 'site-id')
  vi.stubEnv('CUSTOMER_AUTH_IP_HEADER', '')
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('what leaves the server', () => {
  it('shortens IP addresses to the network', () => {
    expect(shortenIp('203.0.113.77')).toBe('203.0.113.0')
    expect(shortenIp('::ffff:203.0.113.77')).toBe('203.0.113.0')
    expect(shortenIp('2001:db8:1:2:3:4:5:6')).toBe('2001:db8:1::')
    expect(shortenIp('2001:db8::1')).toBe('2001:db8:0::')
    expect(shortenIp('::1')).toBe('0:0:0::')
    expect(shortenIp('nonsense')).toBeUndefined()
    expect(shortenIp(null)).toBeUndefined()
  })

  it('sends the page, campaign tags and the referring site, nothing else', () => {
    expect(
      message({
        path: '/leistungen',
        query: 'utm_source=flyer&email=a%40b.de&next=%2Faccount',
        referrer: 'https://www.google.com/search?q=private+words',
      }),
    ).toEqual({
      type: 'event',
      payload: {
        website: 'site-id',
        hostname: 'rheino.test',
        url: '/leistungen?utm_source=flyer',
        referrer: 'https://www.google.com/',
        ip: '203.0.113.0',
        userAgent: 'Test browser',
      },
    })
    expect(message({ path: '/', referrer: `${SITE}/preise` })?.payload).not.toHaveProperty(
      'referrer',
    )
  })

  it('respects Do Not Track and Global Privacy Control', () => {
    expect(message({ path: '/' }, { dnt: '1' })).toBeNull()
    expect(message({ path: '/' }, { 'sec-gpc': '1' })).toBeNull()
  })

  it('never records portal, email-link or preview pages', () => {
    for (const path of [
      '/account',
      '/en/account/orders/7',
      '/reset-password',
      '/en/verify-email',
      '/preview/home',
    ])
      expect(message({ path })).toBeNull()
    expect(message({ path: '/preview/home', event: 'email_click' })).toBeNull()
    expect(message({ path: '/account/requests/12', event: 'quote_sent' })?.payload.url).toBe(
      '/account',
    )
  })

  it('is off without a website ID', () => {
    vi.stubEnv('UMAMI_WEBSITE_ID', '')
    expect(message({ path: '/' })).toBeNull()
  })

  it('accepts only known events and plain paths', () => {
    expect(visitSchema.safeParse({ path: '/', event: 'contact_sent' }).success).toBe(true)
    expect(visitSchema.safeParse({ path: '/', event: 'made_up' }).success).toBe(false)
    for (const path of ['//evil.test', 'https://evil.test', '/a?token=1', '/a#b'])
      expect(visitSchema.safeParse({ path }).success).toBe(false)
  })
})

describe('website numbers from Umami', () => {
  const admin = { id: 1, collection: 'users' } as unknown as User & { collection: 'users' }

  it('reads totals, pages, sources and events with the key in a header', async () => {
    vi.stubEnv('UMAMI_API_KEY', 'secret-key')
    const fetchMock = vi.fn(async (input: string, init: RequestInit) => {
      const url = new URL(input)
      expect((init.headers as Record<string, string>).Authorization).toBe('Bearer secret-key')
      expect(input).not.toContain('secret-key')
      if (url.pathname.endsWith('/stats'))
        return Response.json({
          pageviews: '30',
          visitors: 12,
          visits: 14,
          bounces: 2,
          totaltime: 9,
          comparison: { pageviews: 10, visitors: 4, visits: 5, bounces: 1, totaltime: 3 },
        })
      const rows: Record<string, unknown> = {
        path: [{ x: '/', y: 20 }],
        referrer: [
          { x: 'google.com', y: 5 },
          { x: null, y: 7 },
        ],
        event: [{ x: 'contact_sent', y: 2 }],
      }
      return Response.json(rows[url.searchParams.get('type')!])
    })
    vi.stubGlobal('fetch', fetchMock)
    const result = await loadWebsiteStatistics(admin, 7, new Date('2026-12-22T12:00:00Z'))
    expect(result).toMatchObject({
      status: 'ok',
      visitors: 12,
      pageviews: 30,
      previous: { visitors: 4, pageviews: 10 },
      pages: [{ name: '/', count: 20 }],
      sources: [{ name: 'google.com', count: 5 }],
      events: { contact_sent: 2, signup: 0 },
    })
    const first = new URL(fetchMock.mock.calls[0][0])
    expect(
      Number(first.searchParams.get('endAt')) - Number(first.searchParams.get('startAt')),
    ).toBe(7 * 24 * 60 * 60 * 1000)
  })

  it('links to the dashboard and works without an API key', () => {
    vi.stubEnv('UMAMI_API_KEY', '')
    vi.stubEnv('UMAMI_DASHBOARD_URL', '')
    expect(umamiConnection()).toEqual({
      dashboardUrl: 'https://cloud.umami.is/websites/site-id',
      counting: true,
      readable: false,
    })
    vi.stubEnv('UMAMI_API_KEY', 'secret-key')
    vi.stubEnv('UMAMI_DASHBOARD_URL', 'https://stats.rheino.test/')
    expect(umamiConnection()).toMatchObject({
      dashboardUrl: 'https://stats.rheino.test/websites/site-id',
      readable: true,
    })
    vi.stubEnv('UMAMI_WEBSITE_ID', '')
    expect(umamiConnection()).toMatchObject({ counting: false, readable: false })
  })

  it('says so when it is not connected or Umami fails', async () => {
    vi.stubEnv('UMAMI_API_KEY', '')
    expect(await loadWebsiteStatistics(admin, 30)).toEqual({ status: 'off' })
    vi.stubEnv('UMAMI_API_KEY', 'secret-key')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('no', { status: 401 })),
    )
    expect(await loadWebsiteStatistics(admin, 30)).toEqual({ status: 'unavailable' })
  })

  it('refuses customers and visitors', async () => {
    await expect(loadWebsiteStatistics(null, 30)).rejects.toThrow('admin')
    await expect(
      loadWebsiteStatistics({ id: 1, collection: 'customers' } as never, 30),
    ).rejects.toThrow('admin')
  })

  it('falls back to 30 days', () => {
    expect([rangeOf('7'), rangeOf('90'), rangeOf('5'), rangeOf(undefined)]).toEqual([7, 90, 30, 30])
  })
})
