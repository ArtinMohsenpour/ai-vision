'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useActionState, useState, useSyncExternalStore } from 'react'

import { Link } from '@/i18n/navigation'
import { trackEvent } from '@/lib/statistics/track'
import { submitEnquiry, type ContactState } from '@/lib/website/contact-action'
import { contactTopics } from '@/lib/website/contact'
import { buttonClass } from './cms-link'
import { SiteIcon } from './site-icon'

const empty = { name: '', email: '', company: '', topic: '', product: '', message: '' }
const control =
  'min-h-12 w-full min-w-0 rounded-xl border border-border bg-background px-3.5 py-2.5 text-base text-foreground outline-none placeholder:text-muted/75 focus:border-primary focus:ring-1 focus:ring-primary'

/** `?product=<slug>` of a link on a product page. Empty on the server, so the page stays cached. */
const neverChanges = () => () => {}
const askedProduct = () => new URLSearchParams(location.search).get('product') ?? ''

export function ContactForm({ products }: { products: { slug: string; title: string }[] }) {
  const t = useTranslations('Contact')
  const locale = useLocale()
  const [fields, setFields] = useState(empty)
  const [state, action, pending] = useActionState<ContactState, FormData>(async (_, data) => {
    const result = await submitEnquiry(locale, data)
    if (result.status === 'sent') {
      setFields(empty)
      trackEvent('contact_sent')
    }
    return result
  }, {})
  const change = (name: keyof typeof empty, value: string) =>
    setFields((previous) => ({ ...previous, [name]: value }))
  const asked = useSyncExternalStore(neverChanges, askedProduct, () => '')
  const preset = products.some(({ slug }) => slug === asked) ? asked : ''
  const topic = fields.topic || (preset && 'product')
  const product = fields.product || preset
  const topics = contactTopics.filter((option) => option !== 'product' || products.length > 0)
  const status = state.status
  const error = status === 'invalid' || status === 'rateLimited' || status === 'unavailable'

  return (
    <section
      aria-labelledby="contact-form-heading"
      className="min-w-0 scroll-mt-24 rounded-3xl border border-border bg-surface p-5 shadow-card sm:p-8"
      id="contact-form"
    >
      <header className="mb-6">
        <h2 id="contact-form-heading" className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {t('formTitle')}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">{t('formIntro')}</p>
      </header>
      <form action={action}>
        <fieldset disabled={pending} className="grid min-w-0 gap-x-4 gap-y-5 sm:grid-cols-2">
          {(
            [
              { name: 'name', autoComplete: 'name', maxLength: 100 },
              { name: 'email', autoComplete: 'email', maxLength: 254 },
              { name: 'company', autoComplete: 'organization', maxLength: 120 },
            ] as const
          ).map(({ name, autoComplete, maxLength }) => (
            <label key={name} className="grid min-w-0 gap-2 text-sm font-medium">
              <span>
                {t(name)}
                {name === 'company' && (
                  <span className="ml-1.5 font-normal text-muted"> {t('optional')}</span>
                )}
              </span>
              <input
                name={name}
                type={name === 'email' ? 'email' : 'text'}
                autoComplete={autoComplete}
                className={control}
                placeholder={t(`${name}Placeholder`)}
                value={fields[name]}
                onChange={(event) => change(name, event.target.value)}
                maxLength={maxLength}
                required={name !== 'company'}
              />
            </label>
          ))}
          <label className="grid min-w-0 gap-2 text-sm font-medium">
            {t('topic')}
            <select
              name="topic"
              className={control}
              value={topic}
              onChange={(event) => change('topic', event.target.value)}
              required
            >
              <option value="" disabled>
                {t('topicPlaceholder')}
              </option>
              {topics.map((option) => (
                <option key={option} value={option}>
                  {t(`topics.${option}`)}
                </option>
              ))}
            </select>
          </label>
          {topic === 'product' && (
            <label className="grid min-w-0 gap-2 text-sm font-medium sm:col-span-2">
              {t('product')}
              <select
                name="product"
                className={control}
                value={product}
                onChange={(event) => change('product', event.target.value)}
                required
              >
                <option value="" disabled>
                  {t('productPlaceholder')}
                </option>
                {products.map(({ slug, title }) => (
                  <option key={slug} value={slug}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="grid gap-2 text-sm font-medium sm:col-span-2">
            {t('message')}
            <textarea
              name="message"
              className={`${control} min-h-36 resize-y`}
              placeholder={t('messagePlaceholder')}
              value={fields.message}
              onChange={(event) => change('message', event.target.value)}
              minLength={10}
              maxLength={4000}
              required
            />
          </label>
          <div hidden>
            <label>
              Website
              <input name="website" autoComplete="off" tabIndex={-1} />
            </label>
          </div>
        </fieldset>
        <div aria-live="polite" aria-atomic="true">
          {status && (
            <p
              className={`mt-5 rounded-xl border border-border bg-tint p-3 text-sm ${error ? 'text-(--error-text)' : 'text-primary'}`}
            >
              {t(`status.${status}`)}
            </p>
          )}
        </div>
        <div className="mt-6 flex flex-col items-start gap-4 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-70 text-xs leading-relaxed text-muted">
            {t('privacyNote')}{' '}
            <Link
              href="/privacy"
              className="text-foreground underline decoration-border underline-offset-3 hover:decoration-primary"
            >
              {t('privacyLink')}
            </Link>
          </p>
          <button
            type="submit"
            disabled={pending}
            className={`${buttonClass('primary')} min-h-11 shrink-0 gap-2 self-stretch disabled:opacity-60 sm:self-auto`}
          >
            {t(pending ? 'sending' : 'submit')}
            <SiteIcon name="launch" size={17} />
          </button>
        </div>
      </form>
    </section>
  )
}
