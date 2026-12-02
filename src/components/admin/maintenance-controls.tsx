'use client'

import {
  Button,
  useConfig,
  useDocumentInfo,
  useFormModified,
  useFormProcessing,
} from '@payloadcms/ui'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

import type { MaintenanceEnrollment, Order } from '@/payload-types'

type Operation = 'replacement' | 'preview-cancellation' | 'cancel'

export default function MaintenanceControls() {
  const router = useRouter()
  const { config } = useConfig()
  const { collectionSlug, data } = useDocumentInfo()
  const modified = useFormModified()
  const processing = useFormProcessing()
  const [pending, setPending] = useState(false)
  const [ends, setEnds] = useState<string>()
  const [error, setError] = useState<string>()
  const record = data as Order | MaintenanceEnrollment | undefined
  if (!record?.id || !record.maintenanceBilling?.subscriptionId) return null
  const billing = record.maintenanceBilling
  const ended = ['canceled', 'incomplete_expired'].includes(billing.status ?? '')
  const disabled = pending || modified || processing
  const date = (value: string) =>
    new Intl.DateTimeFormat('en-GB', {
      dateStyle: 'long',
      timeZone: 'Europe/Berlin',
    }).format(new Date(value))

  async function run(operation: Operation) {
    if (disabled) return
    setPending(true)
    setError(undefined)
    try {
      const response = await fetch(
        `${config.routes.api}/${collectionSlug}/${record?.id}/manage-maintenance/${operation}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endsAt: ends }),
        },
      )
      const result = await response.json()
      if (!response.ok) throw new Error(result.error)
      if (operation === 'replacement') {
        router.push(`${config.routes.admin}/collections/maintenance-enrollments/${result.id}`)
      } else if (operation === 'cancel') {
        window.location.reload()
      } else {
        setEnds(result.endsAt)
      }
    } catch (error) {
      setEnds(undefined)
      setError(
        error instanceof Error && error.message
          ? error.message
          : 'Could not complete the maintenance action.',
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="field-type contact-reply-actions">
      <strong>Manage subscription</strong>
      <p>
        Prepare a replacement to change the monthly price or send updated details. The customer
        approves it after the current subscription ends.
      </p>
      {modified && <p role="status">Save your changes to use these actions.</p>}
      {billing.endsAt && !ended && <p>Cancellation scheduled for {date(billing.endsAt)}.</p>}
      {ends && (
        <p role="status">
          Maintenance and monthly billing will end on {date(ends)} under the existing notice period.
        </p>
      )}
      <div className="contact-reply-actions__buttons">
        <Button
          type="button"
          disabled={disabled || Boolean(ends)}
          onClick={() => void run('replacement')}
        >
          Prepare replacement offer
        </Button>
        {!ended &&
          !billing.endsAt &&
          (ends ? (
            <>
              <Button
                type="button"
                buttonStyle="secondary"
                disabled={disabled}
                onClick={() => void run('cancel')}
              >
                Confirm cancellation
              </Button>
              <Button
                type="button"
                buttonStyle="secondary"
                disabled={pending}
                onClick={() => setEnds(undefined)}
              >
                Go back
              </Button>
            </>
          ) : (
            <Button
              type="button"
              buttonStyle="secondary"
              disabled={disabled}
              onClick={() => void run('preview-cancellation')}
            >
              Schedule cancellation
            </Button>
          ))}
      </div>
      {pending && <p role="status">Updating maintenance…</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
