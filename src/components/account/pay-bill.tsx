'use client'

import { useTranslations } from 'next-intl'
import { useActionState } from 'react'

import { Link } from '@/i18n/navigation'
import type { CheckoutState } from '@/lib/shop/checkout-state'
import { PortalIcon } from './portal-icons'
import styles from './portal-records.module.css'
import portalStyles from './portal.module.css'

/** "Pay €X" on a payment request, with the same terms checkbox as the order page. */
export function PayBill({
  amount,
  action,
}: {
  amount: string
  action: (state: CheckoutState, form: FormData) => Promise<CheckoutState>
}) {
  const t = useTranslations('Bills')
  const shop = useTranslations('Shop')
  const [state, formAction, pending] = useActionState(action, {})
  const error = state.error
    ? t.has(`errors.${state.error}`)
      ? t(`errors.${state.error}`)
      : shop(`errors.${state.error}`)
    : null
  return (
    <form action={formAction} className={styles.checkout}>
      <label className={styles.terms}>
        <input type="checkbox" name="terms" value="accepted" required />
        <span>
          {shop.rich('terms', {
            link: (chunks) => (
              <Link
                href="/terms"
                target="_blank"
                className="font-medium underline underline-offset-2"
              >
                {chunks}
              </Link>
            ),
          })}
        </span>
      </label>
      {error && (
        <p role="alert" className="text-sm text-[var(--error-text)]">
          {error}
        </p>
      )}
      <button type="submit" disabled={pending} className={portalStyles.primary}>
        {pending ? t('redirecting') : t('pay', { amount })}
      </button>
      <p className={styles.checkoutNote}>
        <PortalIcon name="lock" />
        {t('payIntro')}
      </p>
    </form>
  )
}
