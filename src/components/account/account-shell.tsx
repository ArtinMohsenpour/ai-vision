import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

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
      <div className={styles.content}>{children}</div>
      {!compact && (
        <figure className={styles.landscape}>
          <figcaption className={styles.panelCopy}>
            <p className={styles.panelTitle}>{t('panelTitle')}</p>
            <p className={styles.location}>{t('panelLabel')}</p>
          </figcaption>
        </figure>
      )}
    </section>
  )
}
