'use client'

import { Button, useConfig, useDocumentInfo, useFormModified } from '@payloadcms/ui'
import { useState } from 'react'

import type { ProductSubscription } from '@/payload-types'

/** "Ready" and cancellation on a product subscription (src/lib/shop/product-admin.ts). */
export default function ProductControls() {
  const { config } = useConfig()
  const { data } = useDocumentInfo()
  const modified = useFormModified()
  const [pending, setPending] = useState(false)
  const [ends, setEnds] = useState<string>()
  const [error, setError] = useState<string>()
  const record = data as ProductSubscription | undefined
  const billing = record?.maintenanceBilling
  if (!record?.id || !billing?.subscriptionId) return null
  const ended = ['canceled', 'incomplete_expired'].includes(billing.status ?? '')
  const disabled = pending || modified
  const date = (value: string) =>
    new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'Europe/Berlin' }).format(
      new Date(value),
    )
  const months = record.trialMonths ?? 0

  async function run(path: string, body: object = {}) {
    setPending(true)
    setError(undefined)
    try {
      const response = await fetch(
        `${config.routes.api}/product-subscriptions/${record?.id}/${path}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
      )
      const result = await response.json()
      if (!response.ok) throw new Error(result.error)
      if (path.endsWith('preview-cancellation')) setEnds(result.endsAt)
      else window.location.reload()
    } catch (reason) {
      setEnds(undefined)
      setError(reason instanceof Error && reason.message ? reason.message : 'Could not finish. Try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="field-type contact-reply-actions">
      <strong>{record.needsSetup && !record.readyAt ? 'To do: set it up' : 'Manage'}</strong>
      {!record.readyAt && !ended && (
        <p>
          Press Ready once the product works for this customer.
          {months > 0 &&
            ` The ${months === 1 ? 'free month starts' : `${months} free months start`} then, and the customer gets an email.`}
        </p>
      )}
      {record.readyAt && <p>Ready since {date(record.readyAt)}.</p>}
      {billing.status === 'trialing' && billing.renewsAt && (
        <p>Free until {date(billing.renewsAt)}.</p>
      )}
      {billing.endsAt && !ended && <p>Cancelled: ends on {date(billing.endsAt)}.</p>}
      {ends && <p role="status">The subscription would end on {date(ends)}.</p>}
      {modified && <p role="status">Save your changes to use these actions.</p>}
      <div className="contact-reply-actions__buttons">
        {!record.readyAt && !ended && (
          <Button type="button" disabled={disabled} onClick={() => void run('ready')}>
            Ready
          </Button>
        )}
        {!ended &&
          !billing.endsAt &&
          (ends ? (
            <>
              <Button
                type="button"
                buttonStyle="secondary"
                disabled={disabled}
                onClick={() => void run('manage-maintenance/cancel', { endsAt: ends })}
              >
                Confirm cancellation
              </Button>
              <Button type="button" buttonStyle="secondary" disabled={pending} onClick={() => setEnds(undefined)}>
                Go back
              </Button>
            </>
          ) : (
            <Button
              type="button"
              buttonStyle="secondary"
              disabled={disabled}
              onClick={() => void run('manage-maintenance/preview-cancellation')}
            >
              Cancel for the customer
            </Button>
          ))}
      </div>
      {pending && <p role="status">Working…</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
