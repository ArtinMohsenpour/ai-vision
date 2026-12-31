'use client'

import { Button } from '@payloadcms/ui'
import Link from 'next/link'
import { useEffect, useRef, useState, type FormEvent } from 'react'

type Setup = { key: string; qr: string; recoveryCodes: string[]; setup: string }
type Step = { name: 'password' } | { name: 'code' } | { name: 'setup'; setup: Setup }
type Answer = {
  errors?: { message?: string }[]
  factor?: 'codeRequired' | 'invalidCode' | 'setupRequired' | 'setupExpired' | 'rateLimited'
  setup?: Setup
}

const unavailable = 'Signing in is not possible right now. Try again.'

/** Email and password, then the authenticator code. The first login sets the authenticator up. */
export function LoginForm({
  action,
  forgotHref,
  redirectTo,
}: {
  action: string
  forgotHref: string
  redirectTo: string
}) {
  const [step, setStep] = useState<Step>({ name: 'password' })
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState(false)
  const codeInput = useRef<HTMLInputElement>(null)
  const setupHeading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (step.name === 'code') codeInput.current?.focus()
    if (step.name === 'setup') setupHeading.current?.focus()
  }, [step.name])

  function startAgain() {
    setStep({ name: 'password' })
    setPassword('')
    setCode('')
    setSaved(false)
    setError(undefined)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    // Password managers fill the fields without a change event, so read the form itself.
    const form = new FormData(event.currentTarget)
    const typedEmail = step.name === 'password' ? String(form.get('email') ?? '') : email
    const typedPassword = step.name === 'password' ? String(form.get('password') ?? '') : password
    setEmail(typedEmail)
    setPassword(typedPassword)
    setPending(true)
    setError(undefined)
    try {
      const response = await fetch(action, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: typedEmail,
          password: typedPassword,
          ...(step.name === 'password' ? {} : { code: code.trim() }),
          ...(step.name === 'setup' ? { setup: step.setup.setup } : {}),
        }),
      })
      if (response.ok) {
        // A full page load, so the admin starts with the new session.
        window.location.assign(redirectTo)
        return
      }
      const answer = (await response.json().catch(() => ({}))) as Answer
      const message = answer.errors?.[0]?.message ?? unavailable
      setCode('')
      if (answer.setup) {
        setSaved(false)
        setStep({ name: 'setup', setup: answer.setup })
        setError(answer.factor === 'setupExpired' ? message : undefined)
      } else if (answer.factor === 'codeRequired') setStep({ name: 'code' })
      else setError(message)
    } catch {
      setError(unavailable)
    }
    setPending(false)
  }

  const codeField = (label: string, hint: string) => (
    <div className="field-type text">
      <label className="field-label" htmlFor="field-code">
        {label}
      </label>
      <div className="field-type__wrap">
        <input
          ref={codeInput}
          id="field-code"
          name="code"
          type="text"
          inputMode={step.name === 'setup' ? 'numeric' : 'text'}
          autoComplete="one-time-code"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={64}
          required
          value={code}
          onChange={(event) => setCode(event.target.value)}
          aria-describedby="field-code-hint"
        />
      </div>
      <p className="field-description" id="field-code-hint">
        {hint}
      </p>
    </div>
  )

  return (
    <form className="login__form admin-login" method="post" onSubmit={submit}>
      {step.name === 'password' && (
        <>
          <div className="login__form__inputWrap">
            <div className="field-type email">
              <label className="field-label" htmlFor="field-email">
                Email
              </label>
              <div className="field-type__wrap">
                <input
                  id="field-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  maxLength={254}
                  required
                  defaultValue={email}
                />
              </div>
            </div>
            <div className="field-type password">
              <label className="field-label" htmlFor="field-password">
                Password
              </label>
              <div className="field-type__wrap">
                <input
                  id="field-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  maxLength={1024}
                  required
                />
              </div>
            </div>
          </div>
          <Link href={forgotHref} prefetch={false}>
            Forgot password?
          </Link>
        </>
      )}

      {step.name === 'code' &&
        codeField(
          'Authenticator code',
          'The 6 digits your authenticator app shows for Rheino CMS, or one of your recovery codes.',
        )}

      {step.name === 'setup' && (
        <div className="admin-login__setup">
          <h1 ref={setupHeading} tabIndex={-1}>
            Set up two-factor login
          </h1>
          <p>Every admin signs in with a password and a code from an authenticator app.</p>
          <ol>
            <li>
              <p>Scan this with an authenticator app, for example the one in your password manager.</p>
              {/* A data URL made by the server for this login only. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={step.setup.qr} width={224} height={224} alt="QR code for the authenticator app" />
              <p>
                Or type in this key: <code className="admin-login__key">{step.setup.key}</code>
              </p>
            </li>
            <li>
              <p>
                Save these recovery codes away from your phone. Each one signs you in once if the
                phone is lost.
              </p>
              <ul className="admin-login__codes" aria-label="Recovery codes">
                {step.setup.recoveryCodes.map((value) => (
                  <li key={value}>
                    <code>{value}</code>
                  </li>
                ))}
              </ul>
              <a
                href={`data:text/plain;charset=utf-8,${encodeURIComponent(
                  ['Rheino CMS recovery codes', email, '', ...step.setup.recoveryCodes].join('\n'),
                )}`}
                download="rheino-cms-recovery-codes.txt"
              >
                Download the codes
              </a>
              <label className="admin-login__saved">
                <input
                  type="checkbox"
                  required
                  checked={saved}
                  onChange={(event) => setSaved(event.target.checked)}
                />
                I saved the recovery codes
              </label>
            </li>
            <li>{codeField('Code from the app', 'The 6 digits the app shows now.')}</li>
          </ol>
        </div>
      )}

      {error && (
        <p className="admin-login__error" role="alert">
          {error}
        </p>
      )}
      <Button type="submit" size="large" disabled={pending}>
        {step.name === 'setup' ? 'Finish setup' : 'Login'}
      </Button>
      {step.name !== 'password' && (
        <Button type="button" buttonStyle="none" onClick={startAgain} disabled={pending}>
          Use another account
        </Button>
      )}
    </form>
  )
}
