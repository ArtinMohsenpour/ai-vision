/*
 * Browser protections sent with every response (docs/security.md). next.config.ts sends the
 * baseline; src/proxy.ts adds the strict script rule on the pages that show customer data.
 * Imported by next.config.ts, so keep this file free of `@/` imports.
 */

const development = process.env.NODE_ENV === 'development'

/** Stripe's pages, where a payment form ends up when the browser follows its redirect. */
const STRIPE = 'https://checkout.stripe.com https://billing.stripe.com'

/**
 * Only our own scripts, styles, images and connections; no plugins, no foreign frames or forms.
 *
 * Public pages are cached for everybody, so they can't carry a one-time number (nonce) and allow
 * inline scripts, which Next.js needs. With a nonce, only scripts that carry it run: text that
 * somehow became a script tag does nothing.
 */
export function contentSecurityPolicy(nonce?: string) {
  const scripts = nonce ? `'nonce-${nonce}' 'strict-dynamic'` : "'unsafe-inline'"
  return [
    "default-src 'self'",
    // React needs eval for its error messages in development only.
    `script-src 'self' ${scripts}${development ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "media-src 'self' blob:",
    `connect-src 'self'${development ? ' ws:' : ''}`,
    "worker-src 'self' blob:",
    // The admin's live preview shows our own pages in a frame.
    "frame-src 'self'",
    "frame-ancestors 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    `form-action 'self' ${STRIPE}`,
  ].join('; ')
}

export const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  // For browsers without `frame-ancestors`.
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  {
    key: 'Permissions-Policy',
    value:
      'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), midi=(), display-capture=(), browsing-topics=()',
  },
  // Browsers ignore this on plain http, so a local production run is not affected.
  ...(development
    ? []
    : [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }]),
]

/** Pages with customer data, passwords or links from emails. Rendered per request, never cached. */
const PRIVATE_PAGE =
  /^\/(?:en\/)?(?:account|login|signup|forgot-password|reset-password|verify-email)(?:\/|$)/

export const isPrivatePage = (pathname: string) => PRIVATE_PAGE.test(pathname)
