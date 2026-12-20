import { isSiteIcon } from '@/fields/icons'
import { Link } from '@/i18n/navigation'
import { servicePath } from '@/lib/pages'
import type { ContentItem } from '@/payload-types'
import { Emphasis } from './emphasis'
import { SiteIcon } from './site-icon'
import styles from './use-case-list.module.css'

type UseCase = NonNullable<NonNullable<ContentItem>[number]['useCases']>[number]

/**
 * "Who we build for" as a highlighted list: one large row per kind of business with one line of
 * what we build. When the matching service is published, the whole row links to it (the name is
 * the link; its hit area covers the row).
 */
export function UseCaseList({ useCases }: { useCases: UseCase[] }) {
  return (
    <ul role="list" data-use-case-list="" className={styles.list}>
      {useCases.map((entry, index) => {
        const service = typeof entry.service === 'object' && entry.service?.slug ? entry.service : null
        const name = (
          <>
            {isSiteIcon(entry.icon) && (
              <span className={styles.icon} aria-hidden="true">
                <SiteIcon name={entry.icon} size={20} />
              </span>
            )}
            <span>{entry.title}</span>
          </>
        )
        return (
          <li key={entry.id ?? index} className={styles.row} data-linked={service ? '' : undefined}>
            <span className={styles.index} aria-hidden="true">
              {String(index + 1).padStart(2, '0')}
            </span>
            <h3 className={styles.name}>
              {service ? (
                <Link href={servicePath(service.slug)} className={styles.link}>
                  {name}
                </Link>
              ) : (
                name
              )}
            </h3>
            <p className={styles.text}>
              <Emphasis text={entry.solution} />
              {service && <span className={styles.service}>{service.title}</span>}
            </p>
            {service && (
              <span className={styles.go} aria-hidden="true">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}
