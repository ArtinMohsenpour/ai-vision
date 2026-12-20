import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { ClientMessages } from '@/i18n/client-messages'
import { AuthSwitchPart } from './auth-switch'
import styles from './account.module.css'

export async function AccountShell({
  children,
  compact,
}: {
  children: ReactNode
  compact: boolean
}) {
  const t = await getTranslations('CustomerAuth')
  return (
    <section className={styles.shell} data-compact={compact}>
      <AuthSwitchPart name="auth-shell">
        <div className={styles.surface} />
      </AuthSwitchPart>
      <AuthSwitchPart name="auth-content">
        <div className={styles.content}>
          <ClientMessages namespaces={['CustomerAuth']}>{children}</ClientMessages>
        </div>
      </AuthSwitchPart>
      <AuthSwitchPart name="auth-landscape">
        {compact ? (
          // Where the photo panel folds into when moving here from a wide card, and back out.
          <span className={styles.landscapeFold} />
        ) : (
          <figure className={styles.landscape}>
            <AuthSwitchPart name="auth-landscape-copy">
              <figcaption className={styles.panelCopy}>
                <p className={styles.panelTitle}>{t('panelTitle')}</p>
                <p className={styles.location}>{t('panelLabel')}</p>
              </figcaption>
            </AuthSwitchPart>
          </figure>
        )}
      </AuthSwitchPart>
    </section>
  )
}
