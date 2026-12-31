'use client'

import { Button, useConfig } from '@payloadcms/ui'
import { useState, type KeyboardEvent } from 'react'

export function SecondFactorReset({
  id,
  enabled,
  askCode,
  own,
}: {
  id: number
  enabled: boolean
  /** The acting admin confirms with their own code. */
  askCode: boolean
  own: boolean
}) {
  const { config } = useConfig()
  const [open, setOpen] = useState(false)
  const [code, setCode] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()

  async function reset() {
    if (pending || (askCode && !code.trim())) return
    setPending(true)
    setError(undefined)
    try {
      const response = await fetch(`${config.routes.api}/users/${id}/reset-second-factor`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      })
      // Resetting the own account ends this session, so the reload leads to the login.
      if (response.ok) return window.location.reload()
      const answer = await response.json().catch(() => null)
      setError(answer?.errors?.[0]?.message ?? 'Two-factor login could not be reset. Try again.')
    } catch {
      setError('Two-factor login could not be reset. Try again.')
    }
    setCode('')
    setPending(false)
  }

  // This sits inside Payload's document form: Enter must not save the document.
  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== 'Enter') return
    event.preventDefault()
    void reset()
  }

  return (
    <div className="field-type second-factor" data-second-factor={enabled ? 'on' : 'off'}>
      <span className="field-label">Two-factor login</span>
      <p className="field-description">
        {enabled
          ? 'On. Every login asks for a code from the authenticator app.'
          : 'Not set up yet. The next login on the live site asks for it.'}
      </p>
      {enabled && !open && (
        <Button type="button" buttonStyle="secondary" size="small" onClick={() => setOpen(true)}>
          Set up a new phone
        </Button>
      )}
      {open && (
        <>
          <p className="field-description">
            {own
              ? 'This removes your authenticator and signs you out. Your next login sets up a new one.'
              : 'This removes their authenticator and signs them out. Their next login sets up a new one.'}
          </p>
          {askCode && (
            <>
              <label className="field-label" htmlFor="second-factor-code">
                Your own authenticator code
              </label>
              <input
                id="second-factor-code"
                type="text"
                autoComplete="one-time-code"
                maxLength={64}
                value={code}
                onChange={(event) => setCode(event.target.value)}
                onKeyDown={onKeyDown}
              />
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="second-factor__actions">
            <Button
              type="button"
              buttonStyle="error"
              size="small"
              disabled={pending || (askCode && !code.trim())}
              onClick={() => void reset()}
            >
              Remove authenticator
            </Button>
            <Button
              type="button"
              buttonStyle="secondary"
              size="small"
              disabled={pending}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
