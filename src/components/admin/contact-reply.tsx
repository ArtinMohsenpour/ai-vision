'use client'

import {
  Button,
  useConfig,
  useDocumentInfo,
  useFormModified,
  useFormProcessing,
} from '@payloadcms/ui'
import { useState } from 'react'

import { enquiryReplySubject } from '@/lib/website/contact'
import { defaultReplySender, replyHasPlaceholders, replyText } from '@/lib/website/reply-content'
import type { FormSubmission } from '@/payload-types'

export default function ContactReply({ canSend }: { canSend: boolean }) {
  const { data } = useDocumentInfo()
  const { config } = useConfig()
  const modified = useFormModified()
  const processing = useFormProcessing()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()
  const submission = data as FormSubmission | undefined
  if (!submission?.id) return null
  const { id, email } = submission

  const text = replyText(submission.reply)
  const subject = submission.replySubject?.trim() || enquiryReplySubject(submission.locale)
  const hasPlaceholders = replyHasPlaceholders(text) || replyHasPlaceholders(subject)
  const ready = Boolean(text) && !hasPlaceholders && !modified && !processing && !pending
  const query = new URLSearchParams({
    subject,
    body: text,
  })
  const mailto = `mailto:${encodeURIComponent(email).replace('%40', '@')}?${query.toString().replaceAll('+', '%20')}`

  async function recordReply(method: 'email' | 'external') {
    if (!ready) return
    setPending(true)
    setError(undefined)
    try {
      const response = await fetch(`${config.routes.api}/form-submissions/${id}/reply/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ updatedAt: submission?.updatedAt }),
      })
      if (response.ok) window.location.reload()
      else {
        const body = await response.json()
        setError(
          body.error || 'Could not confirm your reply. Check email delivery before trying again.',
        )
        setPending(false)
      }
    } catch {
      setError('Could not confirm your reply. Check email delivery before trying again.')
      setPending(false)
    }
  }

  return (
    <div className="field-type contact-reply-actions">
      <p>
        Recipient <strong>{email}</strong>
      </p>
      {hasPlaceholders && (
        <p role="status">Fill in the template placeholders, then save your reply.</p>
      )}
      <div className="contact-reply-actions__buttons">
        {canSend && (
          <Button type="button" disabled={!ready} onClick={() => void recordReply('email')}>
            Send reply
          </Button>
        )}
        {ready && <a href={mailto}>Open saved reply in email app</a>}
        <Button
          type="button"
          buttonStyle="secondary"
          disabled={!ready}
          onClick={() => void recordReply('external')}
        >
          Mark as answered externally
        </Button>
      </div>
      {ready && (
        <p>
          For external replies, choose <strong>{submission.replyFrom || defaultReplySender}</strong>{' '}
          in your email app.
        </p>
      )}
      {pending && <p role="status">Recording reply…</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
