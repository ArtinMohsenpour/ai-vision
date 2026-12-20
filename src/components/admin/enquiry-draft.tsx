'use client'

import { Button, useDocumentInfo, useField } from '@payloadcms/ui'

import type { EnquiryCollection } from '@/lib/enquiry-assistant/types'
import type { FormSubmission, QuoteRequest } from '@/payload-types'
import { useEnquiryDraft, type DraftState } from './use-enquiry-draft'

const messages: Record<Exclude<DraftState, 'ready' | 'loading' | 'failed'>, string> = {
  none: 'No draft for this enquiry.',
  pending: 'Writing a draft…',
  stalled: 'No draft arrived. Try again.',
  capped: 'Daily draft limit reached. Reply by hand or try tomorrow.',
}

function QuoteUseDraft({ text }: { text: string }) {
  const { value, setValue } = useField<string>({ path: 'reply' })
  return (
    <Button
      type="button"
      buttonStyle="secondary"
      onClick={() => {
        if (value?.trim() && !window.confirm('Replace your current message with the AI draft?')) return
        setValue(text)
      }}
    >
      Use draft
    </Button>
  )
}

/**
 * The admin's view of an enquiry's AI draft. Only shown to the admin (the drafts collection is
 * admin-only); nothing here reaches the customer until the admin saves or sends a reply.
 */
export default function EnquiryDraftBox({
  collection,
  enabled,
}: {
  collection: EnquiryCollection
  enabled: boolean
}) {
  const { data } = useDocumentInfo()
  const doc = data as (FormSubmission & QuoteRequest) | undefined
  const { draft, state, error, busy, retry } = useEnquiryDraft(collection, doc?.id)
  if (!doc?.id || state === 'loading' || (!enabled && state === 'none')) return null

  const answered = collection === 'form-submissions' ? doc.status !== 'new' : Boolean(doc.repliedAt)
  const canRetry = enabled && !answered && state !== 'pending'
  const message =
    state === 'ready'
      ? undefined
      : state === 'failed'
        ? draft?.failure === 'unreachable'
          ? "Draft failed: the assistant isn't reachable. Try again."
          : 'Draft failed. Try again.'
        : messages[state]

  return (
    <div className="field-type enquiry-draft">
      <h3 className="enquiry-draft__title">AI draft (only you see this)</h3>
      {state === 'ready' && draft && (
        <>
          <p className="enquiry-draft__meta">
            {draft.category && <span>Category: {draft.category}</span>}
            {draft.urgency === 'urgent' && <strong>Urgent</strong>}
          </p>
          {draft.summary && <p>{draft.summary}</p>}
          <pre className="enquiry-draft__text">{draft.draft}</pre>
          <p className="enquiry-draft__hint">
            {collection === 'form-submissions'
              ? 'Use “Insert AI draft” above the reply editor, then check it before sending.'
              : 'Check the draft before saving: saving publishes your message in the customer’s account.'}
          </p>
        </>
      )}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
      <div className="enquiry-draft__buttons">
        {state === 'ready' && draft?.draft && collection === 'quote-requests' && (
          <QuoteUseDraft text={draft.draft} />
        )}
        {canRetry && (
          <Button type="button" buttonStyle="secondary" disabled={busy} onClick={() => void retry()}>
            Draft again
          </Button>
        )}
      </div>
    </div>
  )
}
