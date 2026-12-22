import {
  siAnthropic,
  siCalendly,
  siClaude,
  siCloudflare,
  siDatev,
  siEtsy,
  siFacebook,
  siGmail,
  siGoogle,
  siGoogleanalytics,
  siGooglecalendar,
  siGoogledrive,
  siGooglemaps,
  siGooglemeet,
  siGooglesearchconsole,
  siHetzner,
  siInstagram,
  siKlarna,
  siLetsencrypt,
  siN8n,
  siNextdotjs,
  siNotion,
  siPayloadcms,
  siPaypal,
  siPostgresql,
  siShopify,
  siStripe,
  siSumup,
  siTelegram,
  siTripadvisor,
  siUmami,
  siWhatsapp,
  siWordpress,
  type SimpleIcon,
} from 'simple-icons'

import { isBrand, type BrandName } from '@/fields/brands'

// Named imports only, so the bundle holds just these paths, not the whole Simple Icons set (CC0).
const icons: Record<BrandName, SimpleIcon> = {
  hetzner: siHetzner,
  letsencrypt: siLetsencrypt,
  cloudflare: siCloudflare,
  postgresql: siPostgresql,
  nextdotjs: siNextdotjs,
  payloadcms: siPayloadcms,
  stripe: siStripe,
  paypal: siPaypal,
  klarna: siKlarna,
  umami: siUmami,
  sumup: siSumup,
  google: siGoogle,
  googlemaps: siGooglemaps,
  googlesearchconsole: siGooglesearchconsole,
  googleanalytics: siGoogleanalytics,
  googlecalendar: siGooglecalendar,
  gmail: siGmail,
  googledrive: siGoogledrive,
  googlemeet: siGooglemeet,
  calendly: siCalendly,
  notion: siNotion,
  datev: siDatev,
  whatsapp: siWhatsapp,
  telegram: siTelegram,
  instagram: siInstagram,
  facebook: siFacebook,
  tripadvisor: siTripadvisor,
  shopify: siShopify,
  etsy: siEtsy,
  wordpress: siWordpress,
  n8n: siN8n,
  anthropic: siAnthropic,
  claude: siClaude,
}

/** One logo in the current text color, next to a visible name (hidden from screen readers). */
export function BrandIcon({ brand, size = 18 }: { brand: keyof typeof icons; size?: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} fill="currentColor">
      <path d={icons[brand].path} />
    </svg>
  )
}

/**
 * A quiet row of single-color brand logos in the muted text color (the theme stays olive and
 * cream, so no brand colors). Wordmark-only logos (Zoom, Apple Pay, ...) are left out: they are
 * unreadable at this size. Each logo carries the brand name for screen readers and a tooltip.
 */
export function BrandMarks({ logos, className = '' }: { logos: unknown; className?: string }) {
  const brands = Array.isArray(logos) ? logos.filter(isBrand) : []
  if (!brands.length) return null
  return (
    <ul role="list" data-brand-marks="" className={`flex flex-wrap items-center gap-x-3.5 gap-y-2 ${className}`}>
      {brands.map((brand) => {
        const icon = icons[brand]
        return (
          <li key={brand} className="text-muted transition-colors hover:text-foreground">
            <svg role="img" aria-label={icon.title} viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
              <title>{icon.title}</title>
              <path d={icon.path} />
            </svg>
          </li>
        )
      })}
    </ul>
  )
}
