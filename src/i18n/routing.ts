import { defineRouting } from 'next-intl/routing'

import { internalPath, publicPath } from './paths'

/**
 * German is the default and has no URL prefix (/ueber-uns); English lives under /en (/en/about).
 * The language is never guessed from the browser or a cookie: / is always German.
 * Old /de/... URLs redirect to the unprefixed path.
 * No `Link` response header: canonical and hreflang come from page metadata, and next-intl's
 * header would list the untranslated paths.
 */
export const routing = defineRouting({
  locales: ['de', 'en'],
  defaultLocale: 'de',
  localePrefix: 'as-needed',
  localeDetection: false,
  localeCookie: false,
  alternateLinks: false,
})

export type Locale = (typeof routing.locales)[number]

/**
 * The public path of a page in one language, from its internal path:
 * ('en', '/about') → '/en/about', ('de', '/about') → '/ueber-uns', ('de', '/') → '/'.
 * A German public path works too, as editors may type one: ('en', '/ueber-uns') → '/en/about'.
 */
export function localizedPath(locale: string, path: string) {
  const localized = publicPath(locale, internalPath(path))
  return locale === routing.defaultLocale
    ? localized
    : `/${locale}${localized === '/' ? '' : localized}`
}
