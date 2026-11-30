import { useLocale } from 'next-intl'
import { createNavigation } from 'next-intl/navigation'
import type { ComponentProps } from 'react'

import { routing, servicesOverviewPath } from './routing'

const navigation = createNavigation(routing)
export const { redirect, useRouter, getPathname } = navigation

export function usePathname() {
  const pathname = navigation.usePathname()
  return servicesOverviewPath('en', pathname)
}

export function Link({ href, ...props }: ComponentProps<typeof navigation.Link>) {
  const locale = useLocale()
  const targetLocale = props.locale ?? locale
  const target =
    typeof href === 'string'
      ? servicesOverviewPath(targetLocale, href)
      : { ...href, pathname: href.pathname && servicesOverviewPath(targetLocale, href.pathname) }
  return <navigation.Link {...props} href={target} />
}
