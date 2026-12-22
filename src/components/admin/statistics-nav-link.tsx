'use client'

import { Link, useConfig } from '@payloadcms/ui'
import { usePathname } from 'next/navigation'
import { formatAdminURL } from 'payload/shared'

/** Sidebar link to /admin/statistics, above the groups. Same markup as Payload's own links. */
export default function StatisticsNavLink() {
  const { config } = useConfig()
  const href = formatAdminURL({ adminRoute: config.routes.admin, path: '/statistics' })
  const active = usePathname() === href
  return (
    <Link
      className="nav__link"
      id="nav-statistics"
      href={href}
      prefetch={false}
      aria-current={active ? 'page' : undefined}
    >
      {active && <div className="nav__link-indicator" />}
      <span className="nav__link-label">Statistics</span>
    </Link>
  )
}
