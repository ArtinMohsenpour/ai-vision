import createMiddleware from 'next-intl/middleware'
import { NextResponse, type NextRequest } from 'next/server'

import { redirectTarget } from './i18n/paths'
import { routing } from './i18n/routing'

const handleI18nRouting = createMiddleware(routing)

/**
 * Language routing: German paths have no prefix, English paths start with /en. Old German paths
 * (/about), German segments under /en (/en/ueber-uns) and /de/... redirect once, with 308, to the
 * public path; the query stays. Payload's /admin and /api are excluded below.
 */
export function proxy(request: NextRequest) {
  const target = redirectTarget(request.nextUrl.pathname)
  if (target) {
    const url = request.nextUrl.clone()
    url.pathname = target
    return NextResponse.redirect(url, 308)
  }
  return handleI18nRouting(request)
}

export const config = {
  // Skip Payload (admin, api), Next internals and files with an extension.
  matcher: ['/((?!admin|api|_next|_vercel|.*\\..*).*)'],
}
