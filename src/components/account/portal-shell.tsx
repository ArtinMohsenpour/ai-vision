import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { ClientMessages } from '@/i18n/client-messages'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { signOutCustomer } from '@/lib/customer-auth/actions'
import { getCustomerSession } from '@/lib/customer-auth/session'
import { unreadMessageCount } from '@/lib/messages/unread'
import type { Customer } from '@/payload-types'
import { PortalIcon } from './portal-icons'
import authStyles from './account.module.css'
import styles from './portal.module.css'

export async function PortalShell({
  section,
  user,
  locale,
  children,
}: {
  section:
    | 'profile'
    | 'security'
    | 'orders'
    | 'requests'
    | 'payments'
    | 'invoices'
    | 'projects'
    | 'products'
    | 'messages'
  user: Customer
  locale: Locale
  children: ReactNode
}) {
  const [t, session] = await Promise.all([getTranslations('CustomerPortal'), getCustomerSession()])
  const unread = session ? await unreadMessageCount(session.payload, user) : 0
  const links = [
    { key: 'profile', href: '/account' },
    { key: 'projects', href: '/account/projects' },
    { key: 'products', href: '/account/products' },
    { key: 'messages', href: '/account/messages' },
    { key: 'orders', href: '/account/orders' },
    { key: 'requests', href: '/account/requests' },
    { key: 'payments', href: '/account/payments' },
    { key: 'invoices', href: '/account/invoices' },
    { key: 'security', href: '/account/security' },
  ] as const
  const initials = `${Array.from(user.firstName)[0] ?? ''}${Array.from(user.lastName)[0] ?? ''}`
  return (
    <div className={`${styles.portal} ${authStyles.formTheme}`}>
      <header className={styles.hero}>
        <div className={styles.heroCopy}>
          <h1>{t('title')}</h1>
          <p>{t('intro')}</p>
          <span className={styles.verified}>
            <PortalIcon name="verified" />
            {t('verified')}
          </span>
        </div>
      </header>
      <div className={styles.layout}>
        <aside className={styles.sidebar}>
          <div className={styles.identity}>
            <span aria-hidden="true" className={styles.avatar}>
              {initials}
            </span>
            <div>
              <strong>
                {user.firstName} {user.lastName}
              </strong>
              <span title={user.email}>{user.email}</span>
            </div>
          </div>
          <nav className={styles.navigation} aria-label={t('menu')}>
            {links.map(({ key, href }) => (
              <Link
                key={key}
                href={href}
                prefetch={false}
                aria-current={section === key ? 'page' : undefined}
              >
                <PortalIcon name={key} />
                <span>{t(key)}</span>
                {key === 'messages' && unread > 0 && (
                  <span
                    className={styles.badge}
                    data-unread-messages={unread}
                    aria-label={t('unreadMessages', { count: unread })}
                  >
                    {unread > 99 ? '99+' : unread}
                  </span>
                )}
                <PortalIcon name="arrow" />
              </Link>
            ))}
          </nav>
          <form className={styles.logout} action={signOutCustomer.bind(null, locale)}>
            <button type="submit">
              <PortalIcon name="logout" />
              {t('signOut')}
            </button>
          </form>
        </aside>
        <div className={styles.content}>
          <ClientMessages namespaces={[
              'CustomerAuth',
              'CustomerPortal',
              'Bills',
              'Shop',
              'ProductAccount',
              'ProductOrder',
            ]}>
            {children}
          </ClientMessages>
        </div>
      </div>
    </div>
  )
}
