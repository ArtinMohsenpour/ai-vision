import type { ReactNode } from 'react'

import { Link } from '@/i18n/navigation'
import { PortalIcon } from './portal-icons'
import styles from './portal-records.module.css'
import portalStyles from './portal.module.css'

type RecordKind = 'payments' | 'requests' | 'invoices' | 'messages'

export function PortalRecordHeading({
  kind,
  id,
  title,
  detail,
  status,
}: {
  kind: RecordKind
  id: string
  title: string
  detail: ReactNode
  status?: ReactNode
}) {
  return (
    <header className={`${portalStyles.card} ${portalStyles.cardHeading} ${styles.heading}`}>
      <span className={styles.icon}>
        <PortalIcon name={kind} />
      </span>
      <div className={styles.headingCopy}>
        <h2 id={id}>{title}</h2>
        <p className={styles.metadata}>{detail}</p>
      </div>
      {status && <div className={styles.headingStatus}>{status}</div>}
    </header>
  )
}

export function PortalRecordRow({
  kind,
  id,
  title,
  reference,
  date,
  linkLabel,
  status,
  amount,
  href = `/account/${kind}/${id}`,
}: {
  kind: RecordKind | 'orders'
  id: number
  title: string
  reference?: string
  date?: string | null
  linkLabel: string
  status: ReactNode
  amount?: string
  href?: string
}) {
  return (
    <li className={styles.record} data-bill-row={kind === 'payments' ? '' : undefined}>
      <span className={styles.recordIcon}>
        <PortalIcon name={kind} />
      </span>
      <div className={styles.recordCopy}>
        <Link href={href} aria-label={`${linkLabel} · ${title}`} className={styles.recordLink}>
          {title}
        </Link>
        <p className={styles.metadata}>
          {reference && <span>{reference}</span>}
          {date && <span>{date}</span>}
        </p>
      </div>
      <div className={styles.recordStatus}>{status}</div>
      {amount && <p className={styles.recordAmount}>{amount}</p>}
      <span className={styles.recordArrow}>
        <PortalIcon name="arrow" />
      </span>
    </li>
  )
}

export function PortalRecordEmpty({
  kind,
  title,
  description,
  children,
}: {
  kind: RecordKind
  title: string
  description: string
  children?: ReactNode
}) {
  return (
    <div className={styles.empty}>
      <span className={styles.icon}>
        <PortalIcon name={kind} />
      </span>
      <p className={styles.emptyTitle}>{title}</p>
      <p className={styles.emptyCopy}>{description}</p>
      {children}
    </div>
  )
}
