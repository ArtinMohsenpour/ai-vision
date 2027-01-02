/**
 * German public paths. Code, the CMS link picker and stored rich-text links use the internal
 * (English) paths; the table is applied only when a public URL is built. Only the first segment
 * is translated: deeper segments (<slug>, order, quote) keep their names. English public paths
 * equal the internal paths (plus the /en prefix, which `localizedPath` adds).
 */
export const GERMAN_SEGMENTS: Readonly<Record<string, string>> = Object.freeze({
  about: 'ueber-uns',
  pricing: 'preise',
  'how-it-works': 'so-arbeiten-wir',
  contact: 'kontakt',
  privacy: 'datenschutz',
  terms: 'agb',
  services: 'leistungen',
  products: 'produkte',
  guides: 'ratgeber',
})

/** Services whose address changed. The old address redirects, including its order and quote pages. */
const RENAMED_SERVICES = new Map([['ki-telefon-und-chat-assistenten', 'ki-chat-assistenten']])

/** '/services/<old slug>/order' → '/services/<new slug>/order'; other internal paths stay. */
function currentServicePath(internal: string) {
  const [, slug, rest] = /^\/services\/([^/]+)(.*)$/s.exec(internal) ?? []
  const renamed = slug ? RENAMED_SERVICES.get(slug) : undefined
  return renamed ? `/services/${renamed}${rest}` : internal
}

const toGerman = new Map(Object.entries(GERMAN_SEGMENTS))
const toInternal = new Map(Object.entries(GERMAN_SEGMENTS).map(([internal, german]) => [german, internal]))

/** Replaces a whole first segment found in `segments`; the rest of the path, the query and the hash stay. */
function translateFirstSegment(path: string, segments: ReadonlyMap<string, string>) {
  const [, segment, rest] = /^\/([^/?#]+)(.*)$/s.exec(path) ?? []
  const translated = segment ? segments.get(segment) : undefined
  return translated ? `/${translated}${rest}` : path
}

/** The public path of an internal path without the language prefix: ('de', '/about') → '/ueber-uns'. */
export function publicPath(locale: string, internal: string): string {
  return locale === 'de' ? translateFirstSegment(internal, toGerman) : internal
}

/** The internal path of a public path without the language prefix: '/ueber-uns' → '/about'. */
export function internalPath(publicPathWithoutLocale: string): string {
  return translateFirstSegment(publicPathWithoutLocale, toInternal)
}

/** The public path a request path belongs at (see `redirectTarget`). */
function canonicalPath(pathname: string): string {
  const [, locale, rest] = /^\/(de|en)(?=\/|$)(.*)$/s.exec(pathname) ?? []
  // /de/... is the German path without the prefix. The rest is resolved here too, so it's one hop.
  if (locale === 'de') return canonicalPath(rest || '/')
  if (locale === 'en') {
    const internal = currentServicePath(internalPath(rest || '/'))
    return internal === '/' ? '/en' : `/en${internal}`
  }
  return publicPath('de', currentServicePath(internalPath(pathname)))
}

/**
 * Where a request path redirects to, or null when it is already a public path:
 * - old German paths: '/about' → '/ueber-uns', '/services/x/order' → '/leistungen/x/order'
 * - German segments under /en: '/en/ueber-uns' → '/en/about'
 * - /de/...: '/de/about' → '/ueber-uns'
 * - renamed services: '/leistungen/<old slug>' → '/leistungen/<new slug>'
 * It returns the final path, so redirects never chain. Paths outside the table ('/', '/faq',
 * account and auth pages) stay as they are.
 */
export function redirectTarget(pathname: string): string | null {
  const target = canonicalPath(pathname)
  return target === pathname ? null : target
}
