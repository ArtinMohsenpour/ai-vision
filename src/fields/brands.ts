import type { SelectField } from 'payload'

/**
 * Brand logos editors can show on cards, timeline steps and "Who we help" cards (SVGs from the
 * Simple Icons package, rendered in src/components/site/brand-marks.tsx). Only list tools and
 * services Rheino really uses or connects to: a logo is a factual reference, never an endorsement.
 */
export const BRANDS = {
  hetzner: 'Hetzner (hosting in Germany)',
  letsencrypt: "Let's Encrypt (HTTPS)",
  cloudflare: 'Cloudflare',
  postgresql: 'PostgreSQL',
  nextdotjs: 'Next.js',
  payloadcms: 'Payload CMS',
  stripe: 'Stripe',
  paypal: 'PayPal',
  klarna: 'Klarna',
  umami: 'Umami (cookie-free statistics)',
  sumup: 'SumUp',
  google: 'Google',
  googlemaps: 'Google Maps',
  googlesearchconsole: 'Google Search Console',
  googleanalytics: 'Google Analytics',
  googlecalendar: 'Google Calendar',
  gmail: 'Gmail',
  googledrive: 'Google Drive',
  googlemeet: 'Google Meet',
  calendly: 'Calendly',
  notion: 'Notion',
  datev: 'DATEV',
  whatsapp: 'WhatsApp',
  telegram: 'Telegram',
  instagram: 'Instagram',
  facebook: 'Facebook',
  tripadvisor: 'Tripadvisor',
  shopify: 'Shopify',
  etsy: 'Etsy',
  wordpress: 'WordPress',
  n8n: 'n8n (automation)',
  anthropic: 'Anthropic',
  claude: 'Claude',
} as const

export type BrandName = keyof typeof BRANDS

export const brandOptions = Object.entries(BRANDS).map(([value, label]) => ({ value, label }))

export const isBrand = (value: unknown): value is BrandName =>
  typeof value === 'string' && Object.hasOwn(BRANDS, value)

/** Optional row of brand logos (multi-select), added to cards, steps and use cases. */
export const logosField: SelectField = {
  name: 'logos',
  type: 'select',
  hasMany: true,
  options: brandOptions,
  admin: {
    description:
      'Optional small logos, for example the hosting provider or the apps a solution connects to. Only tools and services we really use; a logo is not an endorsement.',
  },
}
