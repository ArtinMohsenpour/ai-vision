import { answersParam } from '@/lib/shop/pricing'

/**
 * Fixed website pages. Each one has its own route folder under
 * `src/app/(frontend)/[locale]/` and its own Payload global with the same slug.
 * Add a page here, add its route folder, then create a migration.
 */
export const websitePages = [
  { slug: 'home', path: '/', de: 'Startseite', en: 'Home' },
  { slug: 'services-overview', path: '/services', de: 'Leistungen', en: 'Services' },
  { slug: 'products-overview', path: '/products', de: 'Produkte', en: 'Products' },
  { slug: 'pricing', path: '/pricing', de: 'Pakete & Preise', en: 'Packages & pricing' },
  { slug: 'about', path: '/about', de: 'Über uns', en: 'About us' },
  { slug: 'how-it-works', path: '/how-it-works', de: 'So arbeiten wir', en: 'How we work' },
  { slug: 'faq', path: '/faq', de: 'Häufige Fragen', en: 'FAQ' },
  { slug: 'guides-overview', path: '/guides', de: 'Ratgeber', en: 'Guides' },
  { slug: 'contact', path: '/contact', de: 'Kontakt', en: 'Contact' },
  { slug: 'impressum', path: '/impressum', de: 'Impressum', en: 'Legal notice' },
  { slug: 'privacy', path: '/privacy', de: 'Datenschutz', en: 'Privacy policy' },
  { slug: 'terms', path: '/terms', de: 'AGB', en: 'Terms and conditions' },
] as const

export type WebsitePageSlug = (typeof websitePages)[number]['slug']
export type WebsiteLocale = 'de' | 'en'

export function websitePage(slug: string) {
  return websitePages.find((page) => page.slug === slug)
}

/** Entry point for the website's customer account. */
export const LOGIN_PATH = '/login'

export const servicePath = (slug: string) => `/services/${slug}`

export const productPath = (slug: string) => `/products/${slug}`

/** The order page of a product, optionally with a package and a code already chosen. */
export function productOrderPath(
  slug: string,
  chosen: { package?: string | null; code?: string | null } = {},
) {
  const query = (['package', 'code'] as const)
    .flatMap((key) => (chosen[key] ? [`${key}=${encodeURIComponent(chosen[key])}`] : []))
    .join('&')
  return `/products/${slug}/order${query ? `?${query}` : ''}`
}

/** The contact form, already set to an enquiry about this product. */
export const productEnquiryPath = (slug: string) => `/contact?product=${slug}#contact-form`

/** The order page of a service that can be ordered online. */
export const orderPath = (slug: string) => `/services/${slug}/order`

/** The quote request page of a service that sells anything (online or by quote). */
export const quotePath = (slug: string) => `/services/${slug}/quote`

/** The quote page with the chosen answers in its query ("question:answer" pairs). */
export function quoteSelectionPath(slug: string, answers: Readonly<Record<string, string>>) {
  const param = answersParam(answers)
  return `${quotePath(slug)}${param ? `?answers=${param}` : ''}`
}

/**
 * The order page with a selection in its query (extras, maintenance plan, answers as
 * "question:answer" pairs and a discount code), as the page reads it. IDs are validated before
 * they get here.
 */
export function orderSelectionPath(
  slug: string,
  extraIds: readonly string[],
  maintenance = 'none',
  answers: Readonly<Record<string, string>> = {},
  discountCode: string | null = null,
) {
  const pairs = Object.entries(answers).map(([question, answer]) => `${question}:${answer}`)
  const query = [
    ...(extraIds.length ? [`extras=${extraIds.join(',')}`] : []),
    ...(maintenance !== 'none' ? [`maintenance=${maintenance}`] : []),
    ...(pairs.length ? [`answers=${pairs.join(',')}`] : []),
    ...(discountCode ? [`code=${encodeURIComponent(discountCode)}`] : []),
  ].join('&')
  return `${orderPath(slug)}${query ? `?${query}` : ''}`
}
