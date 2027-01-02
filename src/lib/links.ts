import { internalPath } from '@/i18n/paths'
import { localizedPath } from '@/i18n/routing'

import { productPath, servicePath, websitePage } from './pages'

/** A local path without a language prefix (next-intl adds /en for English). Returns null when unsafe. */
export function internalHref(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null
  const slug = value.trim()
  if (/^[a-z][a-z\d+.-]*:/i.test(slug) || /[\\\s\u0000-\u001f]/.test(slug)) return null
  const href = slug.startsWith('/') ? slug : `/${slug}`
  if (href.startsWith('//') || /^\/(de|en)(\/|$|[?#])/.test(href)) return null
  try {
    const decoded = decodeURIComponent(href)
    if (decoded.startsWith('//') || /[\\\u0000-\u001f]/.test(decoded)) return null
  } catch {
    return null
  }
  return href
}

/** An absolute http(s) URL without credentials, or null. */
export function externalHref(value: unknown): string | null {
  if (typeof value !== 'string') return null
  try {
    const url = new URL(value.trim())
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null
    return url.href
  } catch {
    return null
  }
}

export type StoredLink = {
  type?: string | null
  page?: string | null
  service?: number | { slug?: string | null } | null
  product?: number | { slug?: string | null; state?: string | null } | null
  url?: string | null
  newTab?: boolean | null
}

export type ResolvedLink = { href: string; external: boolean; newTab: boolean }

/** Resolves a CMS link group (see src/fields/link.ts) to a safe href, or null when it must not render. */
export function resolveLink(link: StoredLink | null | undefined): ResolvedLink | null {
  if (!link) return null
  const newTab = Boolean(link.newTab)
  if (link.type === 'internal') {
    const page = link.page ? websitePage(link.page) : undefined
    if (page) return { href: page.path, external: false, newTab }
    const slug = typeof link.service === 'object' ? link.service?.slug : null
    if (slug) return { href: servicePath(slug), external: false, newTab }
    const product = typeof link.product === 'object' ? link.product : null
    if (!product?.slug) return null
    // A product in preparation has no page yet, only its place on the overview.
    const href =
      product.state === 'available' ? productPath(product.slug) : websitePage('products-overview')!.path
    return { href, external: false, newTab }
  }
  if (link.type === 'external') {
    const href = externalHref(link.url)
    return href ? { href, external: true, newTab } : null
  }
  return null
}

/**
 * Links inside rich text: local paths become public paths (German segments translated, /en for
 * English, see `localizedPath`); mailto, tel and http(s) stay as they are.
 */
export function richTextHref(value: unknown, locale: string): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (/^(mailto|tel):[^\s]+$/i.test(trimmed)) return trimmed
  if (trimmed.startsWith('#')) return /^#[\w-]+$/.test(trimmed) ? trimmed : null
  const local = internalHref(trimmed.startsWith('/') ? trimmed : null)
  if (local) return localizedPath(locale, local)
  return externalHref(trimmed)
}

/**
 * The slug of the service a rich-text link points at: its page, order or quote form, by the
 * internal path (/services/<slug>) or the German public one (/leistungen/<slug>). English public
 * paths (/en/...) are not valid rich-text links (see `internalHref`), so they never match.
 */
export function serviceLinkSlug(url: unknown): string | undefined {
  const href = internalHref(url)
  if (!href) return undefined
  return internalPath(href).match(
    /^\/services\/([a-z0-9-]+)(?:\/(?:order|quote))?\/?(?:[?#]|$)/,
  )?.[1]
}
