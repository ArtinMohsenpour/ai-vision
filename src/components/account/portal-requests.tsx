import { getFormatter, getTranslations } from 'next-intl/server'

import { Link } from '@/i18n/navigation'
import type { QuoteRequest } from '@/payload-types'
import { PortalRecordEmpty, PortalRecordHeading, PortalRecordRow } from './portal-records'
import styles from './portal-records.module.css'
import portalStyles from './portal.module.css'

const statusTones: Record<QuoteRequest['status'], string> = {
  new: 'neutral',
  in_review: 'attention',
  answered: 'positive',
  declined: 'negative',
}

export async function RequestStatus({ status }: { status: QuoteRequest['status'] }) {
  const t = await getTranslations('QuoteRequests')
  return (
    <span data-tone={statusTones[status]} className={styles.status}>
      {t(`status.${status}`)}
    </span>
  )
}

export async function PortalRequests({ requests }: { requests: QuoteRequest[] }) {
  const [t, format] = await Promise.all([getTranslations('QuoteRequests'), getFormatter()])

  return (
    <section className={styles.records} aria-labelledby="requests-heading">
      <PortalRecordHeading
        kind="requests"
        id="requests-heading"
        title={t('title')}
        detail={t('intro')}
      />
      {requests.length === 0 ? (
        <PortalRecordEmpty kind="requests" title={t('emptyTitle')} description={t('emptyBody')}>
          <Link href="/services" className={portalStyles.primary}>
            {t('browseServices')}
          </Link>
        </PortalRecordEmpty>
      ) : (
        <ul role="list" className={styles.listPanel}>
          {requests.map((request) => {
            const number = request.number ?? String(request.id)
            return (
              <PortalRecordRow
                key={request.id}
                kind="requests"
                id={request.id}
                title={request.serviceTitle || t('heading', { number })}
                reference={request.serviceTitle ? number : undefined}
                date={t('sentOn', {
                  date: format.dateTime(new Date(request.createdAt), { dateStyle: 'medium' }),
                })}
                linkLabel={t('viewRequest', { number })}
                status={<RequestStatus status={request.status} />}
              />
            )
          })}
        </ul>
      )}
    </section>
  )
}
