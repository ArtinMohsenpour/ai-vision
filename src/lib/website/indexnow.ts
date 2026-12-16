import { localizedPath } from '@/i18n/routing'
import type { WebsiteLocale } from '@/lib/pages'
import { isIndexingOn } from '@/lib/website/indexing'
import { siteOrigin } from '@/lib/website/metadata'

export const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow'

export function indexNowPayload(urls: string[], key: string, origin: string) {
  return {
    host: new URL(origin).host,
    key,
    keyLocation: `${origin}/indexnow.txt`,
    urlList: [...new Set(urls)],
  }
}

/** Absolute public URLs of the given internal paths, one per locale. */
export function publicUrls(paths: string[], locales: WebsiteLocale[]): string[] {
  const origin = siteOrigin()
  return paths.flatMap((path) => locales.map((locale) => `${origin}${localizedPath(locale, path)}`))
}

/**
 * Tells IndexNow-capable search engines (Bing and others) about changed URLs. One request per
 * publish. It never throws: any failure resolves to `'failed'` so publishing is never affected.
 */
export async function pingIndexNow(
  urls: string[],
  opts: { fetch?: typeof fetch; timeoutMs?: number; env?: NodeJS.ProcessEnv } = {},
): Promise<'skipped' | 'sent' | 'failed'> {
  try {
    const env = opts.env ?? process.env
    const key = env.INDEXNOW_KEY?.trim()
    if (!isIndexingOn(env) || !key || urls.length === 0) return 'skipped'
    const send = opts.fetch ?? fetch
    const timeoutMs = opts.timeoutMs ?? 3000
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    const timeout = new Promise<'failed'>((resolve) => {
      timer = setTimeout(() => {
        controller.abort()
        resolve('failed')
      }, timeoutMs)
    })
    const request = send(INDEXNOW_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(indexNowPayload(urls, key, siteOrigin())),
      signal: controller.signal,
    }).then((response): 'sent' | 'failed' => (response.ok ? 'sent' : 'failed'))
    try {
      return await Promise.race([request, timeout])
    } finally {
      clearTimeout(timer)
      request.catch(() => {})
    }
  } catch {
    return 'failed'
  }
}
