'use client'

import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

import { clearSelection } from '@/lib/shop/saved-selection'

const INTERVAL = 3_000
const ATTEMPTS = 20

/**
 * Shown after the redirect back from Stripe, on an order or a payment request (no `serviceSlug`).
 * The redirect itself changes nothing: the page re-reads the order or payment request until the
 * webhook has confirmed the payment.
 */
export function CheckoutReturn({
  paid,
  failed = false,
  serviceSlug,
}: {
  paid: boolean
  failed?: boolean
  serviceSlug?: string | null
}) {
  const t = useTranslations('CustomerPortal')
  const router = useRouter()
  const [attempts, setAttempts] = useState(0)

  // Paid: the saved selection on the order page has done its job.
  useEffect(() => {
    if (paid && serviceSlug) clearSelection(serviceSlug)
  }, [paid, serviceSlug])

  useEffect(() => {
    if (paid || failed || attempts >= ATTEMPTS) return
    const timer = setTimeout(() => {
      router.refresh()
      setAttempts((count) => count + 1)
    }, INTERVAL)
    return () => clearTimeout(timer)
  }, [paid, failed, attempts, router])

  return (
    <div
      role="status"
      className={`mb-6 rounded-2xl p-4 text-sm ${paid ? 'bg-accent text-primary' : 'border border-border'}`}
    >
      {paid ? (
        <p className="font-semibold">{t('paymentReceived')}</p>
      ) : failed ? (
        <p className="font-semibold">{t('paymentNotCompleted')}</p>
      ) : (
        <>
          <p className="font-semibold">{t('confirming')}</p>
          {attempts >= ATTEMPTS && <p className="mt-1 text-muted">{t('confirmingSlow')}</p>}
        </>
      )}
    </div>
  )
}
