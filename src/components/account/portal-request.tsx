import { getFormatter, getTranslations } from 'next-intl/server'

import { Link } from '@/i18n/navigation'
import type { Bill, QuoteRequest } from '@/payload-types'
import { BillRecordRow } from './portal-bills'
import { PortalIcon } from './portal-icons'
import { PortalRecordHeading } from './portal-records'
import { RequestStatus } from './portal-requests'
import { QuoteSent } from './quote-sent'
import styles from './portal-records.module.css'

export async function PortalRequest({
  request,
  bills,
  locale,
  sent,
}: {
  request: QuoteRequest
  bills: Bill[]
  locale: 'de' | 'en'
  sent: boolean
}) {
  const [t, format] = await Promise.all([getTranslations('QuoteRequests'), getFormatter()])
  const date = (value: string) => format.dateTime(new Date(value), { dateStyle: 'medium' })
  const number = request.number ?? String(request.id)
  const reference = t('heading', { number })
  const answers = request.answers ?? []
  const awaitingReply = request.status === 'new' || request.status === 'in_review'
  const projectStatus = request.projectStatus === 'quote_only' ? null : request.projectStatus

  return (
    <section className={styles.records} aria-labelledby="request-heading">
      <Link href="/account/requests" className={styles.back}>
        <PortalIcon name="back" />
        {t('back')}
      </Link>
      {sent && (
        <>
          <QuoteSent serviceSlug={request.serviceSlug} />
          <p role="status" className={styles.notice}>
            <PortalIcon name="verified" />
            {t('thanks')}
          </p>
        </>
      )}
      <PortalRecordHeading
        kind="requests"
        id="request-heading"
        title={request.serviceTitle || reference}
        detail={
          <>
            {request.serviceTitle && <span>{reference}</span>}
            <span>{t('sentOn', { date: date(request.createdAt) })}</span>
          </>
        }
        status={
          <div className="flex flex-wrap items-center gap-2">
            <RequestStatus status={request.status} />
            {projectStatus && (
              <span className={styles.status} data-tone="neutral">
                {t('projectWorkStatus', { status: t(`projectStatus.${projectStatus}`) })}
              </span>
            )}
          </div>
        }
      />

      <div className={styles.detailGrid}>
        <section
          className={`${styles.panel} ${styles.reply}`}
          aria-labelledby="request-reply-heading"
        >
          <div className={styles.answerHeading}>
            <span className={styles.icon}>
              <PortalIcon name={awaitingReply && !request.reply ? 'clock' : 'requests'} />
            </span>
            <h3 id="request-reply-heading" className={styles.panelTitle}>
              {t('reply')}
            </h3>
          </div>
          {request.reply ? (
            <>
              <p data-request-reply="" className={styles.prose}>
                {request.reply}
              </p>
              {request.repliedAt && (
                <p className={styles.footnote}>
                  {t('repliedOn', { date: date(request.repliedAt) })}
                </p>
              )}
            </>
          ) : (
            <p className={styles.muted}>{t(awaitingReply ? 'noReply' : 'noReplyClosed')}</p>
          )}
        </section>

        <section
          className={`${styles.panel} ${styles.submission}`}
          aria-labelledby="request-submission-heading"
        >
          <div className={styles.answerHeading}>
            <span className={styles.icon}>
              <PortalIcon name="profile" />
            </span>
            <h3 id="request-submission-heading" className={styles.panelTitle}>
              {t('submission')}
            </h3>
          </div>
          <div className={styles.answerSection}>
            <h4>{t('description')}</h4>
            <p data-request-description="" className={styles.prose}>
              {request.description}
            </p>
          </div>
          {answers.length > 0 && (
            <div className={styles.answerSection}>
              <h4>{t('answers')}</h4>
              <dl className={styles.answers}>
                {answers.map((answer, index) => (
                  <div key={answer.id ?? index}>
                    <dt>{answer.question}</dt>
                    <dd className={styles.prose}>{answer.answer}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </section>
      </div>

      {bills.length > 0 && (
        <section className={styles.listPanel} aria-labelledby="request-bills-heading">
          <h3 id="request-bills-heading" className={styles.listHeading}>
            {t('bills')}
          </h3>
          <ul role="list">
            {bills.map((bill) => (
              <BillRecordRow key={bill.id} bill={bill} locale={locale} />
            ))}
          </ul>
        </section>
      )}
    </section>
  )
}
