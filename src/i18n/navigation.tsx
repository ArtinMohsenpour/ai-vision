import { useLocale } from 'next-intl'
import { createNavigation } from 'next-intl/navigation'
import type { ComponentProps } from 'react'

import { internalPath, publicPath } from './paths'
import { routing } from './routing'

// Only the wrappers below are exported: next-intl's own redirect, useRouter and getPathname would
// not translate German paths. Add a translating wrapper before using one of them.
const navigation = createNavigation(routing)

/** The internal path of the current page (/about on /ueber-uns and on /en/about). */
export function usePathname() {
  return internalPath(navigation.usePathname())
}

/**
 * next-intl's Link for internal paths: German links get their public path (/about → /ueber-uns).
 * A German public path works too, as editors may type one (/ueber-uns → /en/about in English).
 */
export function Link({ href, ...props }: ComponentProps<typeof navigation.Link>) {
  const locale = useLocale()
  const targetLocale = props.locale ?? locale
  const toPublic = (path: string) => publicPath(targetLocale, internalPath(path))
  const target =
    typeof href === 'string'
      ? toPublic(href)
      : { ...href, pathname: href.pathname && toPublic(href.pathname) }
  return <navigation.Link {...props} href={target} />
}
