import createMiddleware from 'next-intl/middleware'
import { NextResponse, type NextRequest } from 'next/server'

import { routing } from './i18n/routing'

const handleI18nRouting = createMiddleware(routing)

/** Language routing: German paths have no prefix, English paths start with /en. Payload's /admin and /api are excluded below. */
export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname
  const destination =
    path === '/en/leistungen'
      ? '/en/services'
      : ['/services', '/de/services', '/de/leistungen'].includes(path)
        ? '/leistungen'
        : null
  if (destination) {
    const url = request.nextUrl.clone()
    url.pathname = destination
    return NextResponse.redirect(url, 308)
  }
  const response = handleI18nRouting(request)
  // The overview metadata supplies canonical, localized URLs for this translated route.
  if (path === '/leistungen' || path === '/en/services') response.headers.delete('link')
  return response
}

export const config = {
  // Skip Payload (admin, api), Next internals and files with an extension.
  matcher: ['/((?!admin|api|_next|_vercel|.*\\..*).*)'],
}
