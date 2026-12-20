import { headers } from 'next/headers'

import { accountOrigin } from './email'

/**
 * The site's own origin when the request comes from it (Origin header, or a same-origin fetch
 * without one), else null. Guards cookie-authenticated actions against cross-site requests.
 */
export function sameOriginRequest(requestHeaders: Headers): string | null {
  const origin = requestHeaders.get('origin')
  const canonical = accountOrigin(origin === 'null' ? null : origin)
  if (
    origin !== canonical &&
    !((!origin || origin === 'null') && requestHeaders.get('sec-fetch-site') === 'same-origin')
  )
    return null
  return canonical
}

export async function customerRequest() {
  const requestHeaders = await headers()
  const canonical = sameOriginRequest(requestHeaders)
  if (!canonical) return null
  return { requestHeaders, canonical }
}
