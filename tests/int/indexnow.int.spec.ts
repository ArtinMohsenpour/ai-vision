import { describe, expect, it, vi } from 'vitest'

import { indexNowGlobal, indexNowService } from '@/hooks/indexnow'
import { localizedPath } from '@/i18n/routing'
import {
  INDEXNOW_ENDPOINT,
  indexNowPayload,
  pingIndexNow,
  publicUrls,
} from '@/lib/website/indexnow'
import { siteOrigin } from '@/lib/website/metadata'

const on = { SITE_INDEXING: 'on', INDEXNOW_KEY: 'k' } as unknown as NodeJS.ProcessEnv

describe('indexNowPayload', () => {
  it('builds the IndexNow body and de-duplicates URLs', () => {
    expect(indexNowPayload(['https://x.de/a', 'https://x.de/a'], 'k', 'https://x.de')).toEqual({
      host: 'x.de',
      key: 'k',
      keyLocation: 'https://x.de/indexnow.txt',
      urlList: ['https://x.de/a'],
    })
  })
})

describe('pingIndexNow', () => {
  it('skips without calling fetch when indexing is off, the key is empty or there are no URLs', async () => {
    const fetchStub = vi.fn()
    const urls = ['https://x.de/a']
    expect(await pingIndexNow(urls, { fetch: fetchStub, env: {} as NodeJS.ProcessEnv })).toBe(
      'skipped',
    )
    const noKey = { SITE_INDEXING: 'on', INDEXNOW_KEY: '' } as unknown as NodeJS.ProcessEnv
    expect(await pingIndexNow(urls, { fetch: fetchStub, env: noKey })).toBe('skipped')
    expect(await pingIndexNow([], { fetch: fetchStub, env: on })).toBe('skipped')
    expect(fetchStub).not.toHaveBeenCalled()
  })

  it('POSTs JSON to the endpoint and returns sent', async () => {
    const fetchStub = vi.fn().mockResolvedValue(new Response(null, { status: 200 }))
    expect(await pingIndexNow(['https://x.de/a'], { fetch: fetchStub, env: on })).toBe('sent')
    expect(fetchStub).toHaveBeenCalledTimes(1)
    const [url, init] = fetchStub.mock.calls[0]
    expect(url).toBe(INDEXNOW_ENDPOINT)
    expect(init.method).toBe('POST')
    expect(init.headers['Content-Type']).toBe('application/json; charset=utf-8')
    expect(JSON.parse(init.body).urlList).toEqual(['https://x.de/a'])
    expect(JSON.parse(init.body).key).toBe('k')
  })

  it('returns failed on a network error, a 500 and a timeout', async () => {
    const urls = ['https://x.de/a']
    const rejecting = vi.fn().mockRejectedValue(new Error('down'))
    expect(await pingIndexNow(urls, { fetch: rejecting, env: on })).toBe('failed')
    const serverError = vi.fn().mockResolvedValue(new Response(null, { status: 500 }))
    expect(await pingIndexNow(urls, { fetch: serverError, env: on })).toBe('failed')
    const hanging = vi.fn(() => new Promise<Response>(() => {}))
    const start = Date.now()
    expect(await pingIndexNow(urls, { fetch: hanging, env: on, timeoutMs: 50 })).toBe('failed')
    expect(Date.now() - start).toBeLessThan(500)
  })
})

describe('publicUrls', () => {
  it('builds absolute URLs for every locale through localizedPath', () => {
    const urls = publicUrls(['/services/websites'], ['de', 'en'])
    expect(urls).toEqual([
      `${siteOrigin()}${localizedPath('de', '/services/websites')}`,
      `${siteOrigin()}${localizedPath('en', '/services/websites')}`,
    ])
  })
})

describe('hooks', () => {
  const published = { _status: 'published', slug: 'websites' }
  // Indexing is off in tests, so these never reach the network; they must return the doc untouched.
  it('return the document right away and never throw', async () => {
    const service = indexNowService as unknown as (args: unknown) => Promise<unknown>
    const global = indexNowGlobal as unknown as (args: unknown) => Promise<unknown>
    await expect(service({ doc: published, previousDoc: {}, req: { context: {} } })).resolves.toBe(published)
    await expect(
      service({ doc: published, previousDoc: {}, req: { context: { skipRevalidate: true } } }),
    ).resolves.toBe(published)
    const page = { _status: 'published' }
    await expect(
      global({ doc: page, previousDoc: {}, global: { slug: 'about' }, req: { context: {} } }),
    ).resolves.toBe(page)
    await expect(
      global({
        doc: page,
        previousDoc: {},
        global: { slug: 'unknown-slug' },
        req: { context: {} },
      }),
    ).resolves.toBe(page)
  })
})
