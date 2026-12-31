import createMiddleware from 'next-intl/middleware'
import { NextRequest, NextResponse } from 'next/server'

import { redirectTarget } from './i18n/paths'
import { routing } from './i18n/routing'
import { contentSecurityPolicy, isPrivatePage } from './lib/security-headers'

const handleI18nRouting = createMiddleware(routing)

/**
 * Language routing: German paths have no prefix, English paths start with /en. Old German paths
 * (/about), German segments under /en (/en/ueber-uns) and /de/... redirect once, with 308, to the
 * public path; the query stays. Payload's /admin and /api are excluded below.
 *
 * Login and account pages also get a one-time number (nonce) for their scripts: Next.js reads it
 * from the request header and puts it on its own script tags, and the browser runs no others.
 */
export function proxy(request: NextRequest) {
  const target = redirectTarget(request.nextUrl.pathname)
  if (target) {
    const url = request.nextUrl.clone()
    url.pathname = target
    return NextResponse.redirect(url, 308)
  }
  if (!isPrivatePage(request.nextUrl.pathname)) return handleI18nRouting(request)

  const policy = contentSecurityPolicy(crypto.randomUUID())
  const headers = new Headers(request.headers)
  headers.set('Content-Security-Policy', policy)
  const response = handleI18nRouting(new NextRequest(request, { headers }))
  response.headers.set('Content-Security-Policy', policy)
  return response
}

export const config = {
  // Skip Payload (admin, api), Next internals and files with an extension.
  matcher: ['/((?!admin|api|_next|_vercel|.*\\..*).*)'],
}
