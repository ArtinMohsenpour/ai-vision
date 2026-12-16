import { internalPath } from '@/i18n/paths'

/**
 * Whether a browser path is a service page, in either language (/leistungen/<slug>,
 * /en/services/<slug>). The overview and the order and quote pages are not.
 */
export function isServicePagePath(path: string): boolean {
  return /^\/services\/[^/]+\/?$/.test(internalPath(path.replace(/^\/en(?=\/|$)/, '')))
}
