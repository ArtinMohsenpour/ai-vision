'use client'

import { useActionState, useEffect, useRef, useState, type FormEvent } from 'react'
import { useLocale, useTranslations } from 'next-intl'

import { Link } from '@/i18n/navigation'
import { localizedPath } from '@/i18n/routing'
import { withAuthNext } from '@/lib/customer-auth/next-path'
import type { AuthField, AuthMode, FormState } from '@/lib/customer-auth/policy'
import {
  profileFieldRules,
  readAuthForm,
  validateAuthField,
  validateAuthForm,
  type AuthInputs,
} from '@/lib/customer-auth/validation/fields'
import { trackEvent } from '@/lib/statistics/track'
import { FeedbackIcon, FieldFeedback, PasswordRequirements } from './auth-feedback'
import { AuthSwitchPart, authLink } from './auth-switch'
import { PortalIcon } from './portal-icons'
import { useEmailLinkFragment } from './use-email-link-fragment'
import styles from './account.module.css'

type Props = {
  mode: AuthMode
  action: (state: FormState, form: FormData) => Promise<FormState>
  status?: 'verified' | 'resetDone' | 'invalidLink'
  /** A validated site path to continue to after login, e.g. an order page. */
  next?: string
}

function MailIcon() {
  return (
    <svg
      aria-hidden="true"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <rect x="3" y="5" width="18" height="14" rx="3" />
      <path d="m4 8 8 5 8-5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function CustomerForm(props: Props) {
  const fragment = useEmailLinkFragment()?.slice(1, 128) ?? null
  const linkPage = props.mode === 'verify-email' || props.mode === 'reset-password'
  return (
    <CustomerFormContent
      key={props.mode + (linkPage ? (fragment ?? '') : '')}
      {...props}
      fragment={fragment}
    />
  )
}

function CustomerFormContent({
  mode,
  action,
  status,
  next,
  fragment,
}: Props & { fragment: string | null }) {
  const continuesOrder = Boolean(next && /^\/services\/[a-z0-9-]+\/order(\?|$)/.test(next))
  const continuesQuote = Boolean(next && /^\/services\/[a-z0-9-]+\/quote(\?|$)/.test(next))
  const keepNext = (pathname: string) => withAuthNext(pathname, next)
  const t = useTranslations('CustomerAuth')
  const locale = useLocale()
  const [state, formAction, pending] = useActionState(action, {})
  const [revealed, setRevealed] = useState({ password: false, confirmation: false })
  const [inputs, setInputs] = useState<AuthInputs>(() => state.values ?? {})
  const [touched, setTouched] = useState<Partial<Record<AuthField, boolean>>>({})
  const [submitted, setSubmitted] = useState(false)
  const [factorMissing, setFactorMissing] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const inboxHeading = useRef<HTMLHeadingElement>(null)
  const invalidVerification = mode === 'verify-email' && status === 'invalidLink'
  const token = invalidVerification ? '' : (fragment ?? '')
  const signup = mode === 'signup'
  // Sign in and Create account use the wide card with the photo panel; the others a narrow one.
  const wide = mode === 'login' || signup
  const reset = mode === 'reset-password'
  const waitingForLink =
    (reset || mode === 'verify-email') && !invalidVerification && fragment === null
  const resumeVerification = mode === 'verify-email' && !waitingForLink && !token
  const choosePassword = reset || signup
  const invalidReset =
    reset && !waitingForLink && (!/^[a-f0-9]{40}$/.test(token) || state.message === 'invalidLink')
  const needsFactor =
    mode === 'login' &&
    (state.message === 'secondFactorRequired' || state.message === 'invalidSecondFactor')
  const factorOnly = needsFactor && Boolean(inputs.password)
  const factorError = factorMissing
    ? 'required'
    : state.message === 'invalidSecondFactor'
      ? 'invalidSecondFactor'
      : undefined

  // What was typed before the page finished loading is only in the fields, not in the state yet;
  // without this the next change would empty them.
  useEffect(() => {
    if (!form.current) return
    const typed = Object.entries(readAuthForm(mode, new FormData(form.current)).inputs)
    const filled = Object.fromEntries(typed.filter(([, value]) => value))
    if (Object.keys(filled).length) setInputs((current) => ({ ...current, ...filled }))
  }, [mode])

  useEffect(() => {
    if (state.sent && signup) trackEvent('signup')
  }, [state, signup])

  useEffect(() => {
    if (state.sent) inboxHeading.current?.focus()
    if (state.errors) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    if (needsFactor) form.current?.querySelector<HTMLElement>('#login-factor')?.focus()
  }, [state, needsFactor])

  function submit(event: FormEvent<HTMLFormElement>) {
    const data = new FormData(event.currentTarget)
    const { inputs: submittedInputs, token: submittedToken } = readAuthForm(mode, data)
    const errors = validateAuthForm(mode, submittedToken, submittedInputs)
    setInputs(submittedInputs)
    setSubmitted(true)
    const missingFactor = needsFactor && !String(data.get('factor') ?? '').trim()
    setFactorMissing(missingFactor)
    const firstInvalid = Object.keys(errors)[0] ?? (missingFactor ? 'factor' : undefined)
    if (firstInvalid) {
      event.preventDefault()
      const input = event.currentTarget.elements.namedItem(firstInvalid)
      requestAnimationFrame(() => {
        if (input instanceof HTMLElement) input.focus()
      })
    }
  }

  function errorFor(name: AuthField) {
    if (submitted || touched[name]) {
      return validateAuthField(mode, name, inputs[name] ?? '', inputs.password ?? '')
    }
    return state.errors?.[name]
  }

  function field(name: AuthField, label: string, autoComplete: string, type = 'text') {
    const error = errorFor(name)
    const profile =
      name === 'firstName' || name === 'lastName' || name === 'company'
        ? profileFieldRules[name]
        : undefined
    const optional = profile?.required === false
    const feedback =
      error === 'profileLength' && profile
        ? t('errors.profileLength', { min: profile.minLength, max: profile.maxLength })
        : error && t(`errors.${error}`)
    const password = name === 'password' || name === 'confirmation'
    const hint = name === 'password' && choosePassword
    const describedBy = [error && `error-${name}`, hint && 'password-hint']
      .filter(Boolean)
      .join(' ')
    return (
      <div className={styles.field}>
        <div className={styles.labelRow}>
          <label htmlFor={name}>
            {label}
            {optional && <span className={styles.optionalLabel}> ({t('optional')})</span>}
          </label>
          {name === 'password' && mode === 'login' && (
            <Link
              className={styles.forgotLink}
              href={keepNext('/forgot-password')}
              transitionTypes={authLink('forward', true)}
            >
              {t('forgotLink')}
            </Link>
          )}
        </div>
        <div className={styles.inputWrap}>
          <input
            id={name}
            name={name}
            type={password && !revealed[name] ? 'password' : type}
            className={password ? styles.withToggle : undefined}
            autoComplete={autoComplete}
            required={!optional}
            value={inputs[name] ?? ''}
            onChange={(event) => {
              const value = event.currentTarget.value
              setInputs((previous) => ({ ...previous, [name]: value }))
            }}
            onBlur={() => setTouched((previous) => ({ ...previous, [name]: true }))}
            autoCapitalize={name === 'email' || password ? 'none' : undefined}
            spellCheck={name === 'email' || password ? false : undefined}
            aria-invalid={Boolean(error)}
            aria-describedby={describedBy || undefined}
          />
          {password && (
            <button
              type="button"
              className={styles.reveal}
              onClick={() => setRevealed((previous) => ({ ...previous, [name]: !previous[name] }))}
              aria-label={
                name === 'confirmation'
                  ? t(revealed[name] ? 'hideConfirmation' : 'showConfirmation')
                  : t(revealed[name] ? 'hidePassword' : 'showPassword')
              }
              aria-controls={name}
            >
              <svg
                aria-hidden="true"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
                <circle cx="12" cy="12" r="2.5" />
                {revealed[name] && <path d="m4 3 16 18" />}
              </svg>
            </button>
          )}
        </div>
        <FieldFeedback name={name} message={feedback} />
      </div>
    )
  }

  if (state.sent && state.message) {
    return (
      <div className={styles.inbox}>
        <span className={styles.mailIcon}>
          <MailIcon />
        </span>
        <h1 ref={inboxHeading} tabIndex={-1} className={styles.title}>
          {t('checkInbox')}
        </h1>
        {state.values?.email && <p className={styles.recipient}>{state.values.email}</p>}
        <p className={styles.intro}>{t(`errors.${state.message}`)}</p>
        <p className={styles.help}>{t('checkSpam')}</p>
        <div className={styles.inboxLinks}>
          <Link
            href={keepNext('/login')}
            className={styles.secondary}
            transitionTypes={authLink('back', !wide)}
          >
            {t('backToLogin')}
          </Link>
          {/* A fresh form lets the visitor correct the address even on the same route. */}
          <a
            href={localizedPath(
              locale,
              keepNext(mode === 'forgot-password' ? '/forgot-password' : '/verify-email'),
            )}
          >
            {t(mode === 'forgot-password' ? 'resetLink' : 'verifyLink')}
          </a>
        </div>
      </div>
    )
  }

  const title = invalidReset
    ? t('expiredResetTitle')
    : needsFactor
      ? t('factorTitle')
      : resumeVerification
        ? t('resendTitle')
        : t(`${mode}.title`)
  const intro = invalidReset
    ? undefined
    : needsFactor
      ? t('factorBody')
      : resumeVerification
        ? t('resendBody')
        : t(`${mode}.body`)
  const message =
    invalidReset || invalidVerification ? 'invalidLink' : needsFactor ? undefined : state.message
  const businessError = errorFor('business')
  return (
    <>
      {((mode === 'login' && !needsFactor) || signup) && (
        <AuthSwitchPart name="auth-tabs">
          <nav className={styles.switcher} aria-label={t('accessNavigation')}>
            <AuthSwitchPart name="auth-tab-marker">
              <span className={styles.tabMarker} data-tab={signup ? 'signup' : 'login'} />
            </AuthSwitchPart>
            <AuthSwitchPart name="auth-tab-login">
              <Link
                aria-current={signup ? undefined : 'page'}
                href={keepNext('/login')}
                transitionTypes={signup ? authLink('back') : undefined}
              >
                {t('signIn')}
              </Link>
            </AuthSwitchPart>
            <AuthSwitchPart name="auth-tab-signup">
              <Link
                aria-current={signup ? 'page' : undefined}
                href={keepNext('/signup')}
                transitionTypes={signup ? undefined : authLink('forward')}
              >
                {t('signUp')}
              </Link>
            </AuthSwitchPart>
          </nav>
        </AuthSwitchPart>
      )}
      {(needsFactor || (mode !== 'login' && !signup)) && (
        <span className={styles.mailIcon}>
          {mode === 'verify-email' ? (
            <MailIcon />
          ) : (
            <PortalIcon name={needsFactor ? 'security' : 'password'} />
          )}
        </span>
      )}
      <h1 className={styles.title}>{title}</h1>
      {intro && <p className={styles.intro}>{intro}</p>}
      {(continuesOrder || continuesQuote) && !needsFactor && (mode === 'login' || signup) && (
        <p className={styles.success} role="status">
          {t(continuesQuote ? 'continueQuote' : 'continueOrder')}
        </p>
      )}
      {mode === 'login' && !needsFactor && (status === 'verified' || status === 'resetDone') && (
        <p className={styles.success} role="status">
          <PortalIcon name="verified" /> {t(status)}
        </p>
      )}
      {message && (
        <div key={message} role="alert" className={styles.alert}>
          <FeedbackIcon />
          <div>
            <p>{t(`errors.${message}`)}</p>
            {message === 'unverified' && (
              <Link href={keepNext('/verify-email')} transitionTypes={authLink('forward', wide)}>
                {t('verifyLink')}
              </Link>
            )}
          </div>
        </div>
      )}
      {invalidReset && (
        <Link
          className={styles.recoveryAction}
          href={keepNext('/forgot-password')}
          transitionTypes={authLink('forward', wide)}
        >
          {t('resetLink')}
        </Link>
      )}
      {waitingForLink && (
        <noscript>
          <p className={styles.help}>{t('enableLink')}</p>
        </noscript>
      )}
      {!invalidReset && !waitingForLink && (
        <form action={formAction} ref={form} onSubmit={submit} noValidate aria-busy={pending}>
          <fieldset className={styles.fields} disabled={pending}>
            {next && <input name="next" type="hidden" value={next} />}
            {(reset || mode === 'verify-email') && (
              <input name="token" type="hidden" value={token} />
            )}
            {signup && (
              <fieldset className={styles.formGroup}>
                <legend>{t('businessDetails')}</legend>
                <div className={styles.fieldRow}>
                  {field('firstName', t('firstName'), 'given-name')}
                  {field('lastName', t('lastName'), 'family-name')}
                </div>
                {field('company', t('company'), 'organization')}
              </fieldset>
            )}
            {signup && <h2 className={styles.groupTitle}>{t('accessDetails')}</h2>}
            {factorOnly && (
              <>
                <input type="hidden" name="email" value={inputs.email ?? ''} />
                <input type="hidden" name="password" value={inputs.password ?? ''} />
              </>
            )}
            {!reset &&
              !factorOnly &&
              (mode !== 'verify-email' || resumeVerification) &&
              field('email', t('email'), mode === 'login' ? 'username' : 'email', 'email')}
            {choosePassword ? (
              <>
                <div className={styles.passwordPair}>
                  {field('password', t(reset ? 'newPassword' : 'password'), 'new-password')}
                  {field('confirmation', t('confirmation'), 'new-password')}
                </div>
                <PasswordRequirements password={inputs.password ?? ''} />
              </>
            ) : (
              mode === 'login' &&
              !factorOnly &&
              field('password', t('password'), 'current-password')
            )}
            {needsFactor && (
              <div className={styles.field}>
                <label htmlFor="login-factor" className={styles.labelRow}>
                  {t('factorLabel')}
                </label>
                <div className={styles.inputWrap}>
                  <input
                    id="login-factor"
                    name="factor"
                    autoComplete="one-time-code"
                    autoCapitalize="none"
                    spellCheck={false}
                    maxLength={64}
                    required
                    onChange={() => setFactorMissing(false)}
                    aria-invalid={Boolean(factorError)}
                    aria-describedby={factorError ? 'error-login-factor' : undefined}
                  />
                </div>
                <FieldFeedback
                  name="login-factor"
                  message={factorError && t(`errors.${factorError}`)}
                />
              </div>
            )}
            {signup && (
              <div className={styles.attestation}>
                <label>
                  <input
                    type="checkbox"
                    id="business"
                    name="business"
                    value="yes"
                    required
                    checked={inputs.business === 'yes'}
                    onChange={(event) => {
                      const business = event.currentTarget.checked ? 'yes' : ''
                      setInputs((previous) => ({ ...previous, business }))
                      setTouched((previous) => ({ ...previous, business: true }))
                    }}
                    aria-invalid={Boolean(businessError)}
                    aria-describedby={businessError ? 'error-business' : undefined}
                  />
                  <span>{t('business')}</span>
                </label>
                <FieldFeedback
                  name="business"
                  message={businessError ? t(`errors.${businessError}`) : undefined}
                />
                <Link href="/privacy">{t('privacy')}</Link>
              </div>
            )}
            <button type="submit" className={styles.submit}>
              {pending
                ? t('pending')
                : t(
                    needsFactor ? 'factorSubmit' : resumeVerification ? 'resend' : `${mode}.submit`,
                  )}
              {!pending && <span aria-hidden="true">→</span>}
            </button>
          </fieldset>
        </form>
      )}
      {needsFactor ? (
        <p className={styles.bottom}>
          <a href={localizedPath(locale, keepNext('/login'))}>{t('backToLogin')}</a>
        </p>
      ) : (
        mode !== 'login' &&
        !signup && (
          <p className={styles.bottom}>
            <Link href={keepNext('/login')} transitionTypes={authLink('back', !wide)}>
              <span aria-hidden="true">← </span>
              {t('backToLogin')}
            </Link>
          </p>
        )
      )}
    </>
  )
}
