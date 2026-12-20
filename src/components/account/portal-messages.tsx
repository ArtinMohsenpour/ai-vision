import { getFormatter, getTranslations } from 'next-intl/server'

import type { CustomerMessage } from '@/payload-types'
import { PortalRecordEmpty, PortalRecordHeading, PortalRecordRow } from './portal-records'
import styles from './portal-records.module.css'

export async function MessageStatus({ read }: { read: boolean }) {
  const t = await getTranslations('Messages')
  return (
    <span data-tone={read ? 'neutral' : 'attention'} className={styles.status}>
      {t(read ? 'read' : 'unread')}
    </span>
  )
}

export async function PortalMessages({ messages }: { messages: CustomerMessage[] }) {
  const [t, format] = await Promise.all([getTranslations('Messages'), getFormatter()])

  return (
    <section className={styles.records} aria-labelledby="messages-heading">
      <PortalRecordHeading
        kind="messages"
        id="messages-heading"
        title={t('title')}
        detail={t('intro')}
      />
      {messages.length === 0 ? (
        <PortalRecordEmpty kind="messages" title={t('emptyTitle')} description={t('emptyBody')} />
      ) : (
        <ul role="list" className={styles.listPanel}>
          {messages.map((message) => (
            <PortalRecordRow
              key={message.id}
              kind="messages"
              id={message.id}
              title={message.subject}
              date={t('sentOn', {
                date: format.dateTime(new Date(message.sentAt ?? message.createdAt), {
                  dateStyle: 'medium',
                }),
              })}
              linkLabel={t('viewMessage')}
              status={<MessageStatus read={Boolean(message.readAt)} />}
            />
          ))}
        </ul>
      )}
    </section>
  )
}
