import { getFormatter, getTranslations } from 'next-intl/server'

import { Link } from '@/i18n/navigation'
import { messageParagraphs, safeMessageLink } from '@/lib/messages/content'
import type { CustomerMessage } from '@/payload-types'
import { PortalIcon } from './portal-icons'
import { PortalRecordHeading } from './portal-records'
import styles from './portal-records.module.css'
import portalStyles from './portal.module.css'

export type MessageProject = { href: string; label: string } | null

export async function PortalMessage({
  message,
  project,
  contact,
}: {
  message: CustomerMessage
  project: MessageProject
  contact: { email?: string; whatsapp?: string }
}) {
  const [t, format] = await Promise.all([getTranslations('Messages'), getFormatter()])
  const date = format.dateTime(new Date(message.sentAt ?? message.createdAt), {
    dateStyle: 'long',
  })
  const paragraphs = messageParagraphs(message.body)
  const link = safeMessageLink(message.link?.url)
  const linkLabel = message.link?.label?.trim() || t('openLink')

  return (
    <section className={styles.records} aria-labelledby="message-heading">
      <Link href="/account/messages" className={styles.back}>
        <PortalIcon name="back" />
        {t('back')}
      </Link>
      <PortalRecordHeading
        kind="messages"
        id="message-heading"
        title={message.subject}
        detail={
          <>
            <span>{t('sentOn', { date })}</span>
            {project && (
              <span>
                {t('project')}:{' '}
                <Link href={project.href} className="underline underline-offset-2">
                  {project.label}
                </Link>
              </span>
            )}
          </>
        }
      />

      <div className={styles.detailGrid} data-main-first="">
        <article className={`${styles.panel} ${styles.mainColumn}`} data-message-body="">
          {paragraphs.map((paragraph, index) => (
            <p key={index} className={styles.prose}>
              {paragraph}
            </p>
          ))}
          {link && (
            <p>
              <a
                href={link}
                target="_blank"
                rel="noopener noreferrer"
                className={`${portalStyles.primary} inline-flex items-center gap-2`}
              >
                {linkLabel}
                <PortalIcon name="external" />
                <span className="sr-only">({t('newTab')})</span>
              </a>
            </p>
          )}
        </article>

        <aside className={`${styles.panel} ${styles.summary}`} aria-labelledby="message-contact">
          <h3 id="message-contact" className={styles.panelTitle}>
            {t('contactTitle')}
          </h3>
          <p className={styles.muted}>{t('contactBody')}</p>
          <ul role="list" className="mt-3 grid gap-2 text-sm">
            <li>
              <Link href="/contact" className="underline underline-offset-2">
                {t('contactForm')}
              </Link>
            </li>
            {contact.email && (
              <li>
                <a
                  href={`mailto:${contact.email}?subject=${encodeURIComponent(message.subject)}`}
                  className="underline underline-offset-2"
                >
                  {t('email', { email: contact.email })}
                </a>
              </li>
            )}
            {contact.whatsapp && (
              <li>
                <a
                  href={`https://wa.me/${contact.whatsapp.slice(1)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-2"
                >
                  {t('whatsapp')} ({contact.whatsapp})
                  <span className="sr-only"> ({t('newTab')})</span>
                </a>
              </li>
            )}
          </ul>
        </aside>
      </div>
    </section>
  )
}
