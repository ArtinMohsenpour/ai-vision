'use client'

import { Button, SelectField, useConfig, useDocumentInfo } from '@payloadcms/ui'
import type { SelectFieldClientComponent } from 'payload'
import { useState } from 'react'

import type { CustomerMessage } from '@/payload-types'

/**
 * Draft offers Sent; a sent message stays sent and says whether its email went out. When it
 * did not, a button sends it again.
 */
const MessageStatusField: SelectFieldClientComponent = ({ field, ...props }) => {
  const { data } = useDocumentInfo()
  const { config } = useConfig()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()
  const saved = data as Partial<CustomerMessage> | undefined
  const status = saved?.status ?? 'draft'
  const notEmailed = status === 'sent' && !saved?.emailedAt
  const options = field.options.filter((option) => {
    const value = typeof option === 'string' ? option : option.value
    return value === status || (status === 'draft' && value === 'sent')
  })
  const description =
    status === 'draft'
      ? 'Choose Sent and save to email the message to the customer and show it in their account. It cannot be changed after that.'
      : notEmailed
        ? 'Shown in the customer’s account. The email has not gone out yet: reload in a moment, or send it again below.'
        : 'Sent and emailed. Delete it from the document menu to remove it from the customer’s account.'

  async function sendAgain() {
    if (!saved?.id) return
    setPending(true)
    setError(undefined)
    try {
      const response = await fetch(`${config.routes.api}/customer-messages/${saved.id}/email`, {
        method: 'POST',
      })
      if (response.ok) return window.location.reload()
      const body = await response.json().catch(() => ({}))
      setError(body.error || 'The email could not be sent. Try again later.')
    } catch {
      setError('The email could not be sent. Try again later.')
    }
    setPending(false)
  }

  return (
    <>
      <SelectField
        {...props}
        field={{
          ...field,
          options,
          admin: {
            ...field.admin,
            placeholder: field.admin?.placeholder,
            isSortable: false,
            description,
            isClearable: false,
          },
        }}
        readOnly={props.readOnly || options.length === 1}
      />
      {notEmailed && (
        <div className="field-type">
          <Button
            type="button"
            buttonStyle="secondary"
            size="small"
            disabled={pending}
            onClick={() => void sendAgain()}
          >
            {pending ? 'Sending …' : 'Send the email again'}
          </Button>
          {error && <p role="alert">{error}</p>}
        </div>
      )}
    </>
  )
}
export default MessageStatusField
