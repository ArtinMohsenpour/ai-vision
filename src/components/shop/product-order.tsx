'use client'

import { useLocale, useTranslations } from 'next-intl'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useActionState, useEffect, useState, useTransition } from 'react'

import { buttonClass } from '@/components/site/cms-link'
import { FreeTrial } from '@/components/site/free-trial'
import { useCustomerStatus } from '@/components/site/use-customer-session'
import { Link } from '@/i18n/navigation'
import { productOrderPath, productPath } from '@/lib/pages'
import { discountAmount, normalizeDiscountCode } from '@/lib/shop/discount'
import { formatEuros } from '@/lib/shop/money'
import { vatFor } from '@/lib/shop/pricing'
import { previewProductCode } from '@/lib/shop/product-actions'
import type {
  ProductCodePreview,
  ProductOrderError,
  ProductOrderState,
} from '@/lib/shop/product-order-state'
import type { ProductOffer, ProductPackage } from '@/lib/shop/product-packages'
import { trackEvent } from '@/lib/statistics/track'

type Props = {
  offer: ProductOffer
  action: (state: ProductOrderState, form: FormData) => Promise<ProductOrderState>
}
type Code = Extract<ProductCodePreview, { ok: true }>

const usual = (packages: ProductPackage[]) =>
  (packages.find(({ highlighted }) => highlighted) ?? packages[0]).id

/** The package and code come from the address, so the page itself stays static and cached. */
export function ProductOrder(props: Props) {
  return (
    <Suspense
      fallback={<Order {...props} initial={usual(props.offer.packages)} initialCode="" />}
    >
      <OrderFromUrl {...props} />
    </Suspense>
  )
}

function OrderFromUrl(props: Props) {
  const params = useSearchParams()
  const { packages } = props.offer
  const wanted = params.get('package')
  return (
    <Order
      {...props}
      initial={packages.some(({ id }) => id === wanted) ? wanted! : usual(packages)}
      initialCode={normalizeDiscountCode(params.get('code')) ?? ''}
    />
  )
}

function Order({
  offer,
  action,
  initial,
  initialCode,
}: Props & { initial: string; initialCode: string }) {
  const t = useTranslations('ProductOrder')
  const products = useTranslations('Products')
  const locale = useLocale() === 'de' ? 'de' : 'en'
  const euros = (cents: number) => formatEuros(cents, locale)
  const router = useRouter()
  const [state, formAction, pending] = useActionState(action, {})
  const [chosen, setChosen] = useState(initial)
  // After a refresh with a changed offer the package may be gone.
  const entry =
    offer.packages.find(({ id }) => id === chosen) ??
    offer.packages.find(({ id }) => id === usual(offer.packages))!
  const monthly = entry.billing === 'monthly'
  const signedIn = useCustomerStatus(usePathname())

  const [code, setCode] = useState<Code | null>(null)
  const [codeInput, setCodeInput] = useState(initialCode)
  const [codeError, setCodeError] = useState<ProductOrderError | null>(null)
  const [checking, startCheck] = useTransition()
  // Checkout knows whether the customer had their free months before.
  const [trialUsed, setTrialUsed] = useState(false)
  useEffect(() => {
    if (state.error === 'offerChanged') router.refresh()
    /* eslint-disable react-hooks/set-state-in-effect -- reacting to the server's answer */
    if (state.error === 'trialUsed') setTrialUsed(true)
    if (state.error?.startsWith('code')) {
      setCode(null)
      setCodeError(state.error)
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [state, router])

  const active = code?.kind === (monthly ? 'trial' : 'discount') ? code : null
  const months =
    !monthly || trialUsed
      ? 0
      : Math.max(offer.trialMonths, active?.kind === 'trial' ? active.months : 0)
  // Display only: checkout prices everything again.
  const discount = active?.kind === 'discount' ? discountAmount(entry.price, active) : 0
  const net = entry.price - discount
  const total = net + vatFor(net, offer.vatRate)
  const returnPath = productOrderPath(offer.slug, { package: entry.id, code: active?.code })

  function remember(packageId: string, value: string | null) {
    const url = new URL(window.location.href)
    url.searchParams.set('package', packageId)
    if (value) url.searchParams.set('code', value)
    else url.searchParams.delete('code')
    window.history.replaceState(null, '', url)
  }

  function choose(next: ProductPackage) {
    setChosen(next.id)
    setCodeError(null)
    // Free months are for subscriptions, percentages for one-off prices.
    const kept = next.billing === entry.billing ? code : null
    setCode(kept)
    remember(next.id, kept?.code ?? null)
  }

  function checkCode(typed: string) {
    startCheck(async () => {
      const result = await previewProductCode(offer.slug, entry.id, typed).catch(() => null)
      if (result?.ok) {
        setCode(result)
        setCodeInput(result.code)
        setCodeError(null)
        remember(entry.id, result.code)
      } else {
        setCode(null)
        setCodeError(result?.error ?? 'unavailable')
        remember(entry.id, null)
      }
    })
  }
  function applyCode() {
    const typed = normalizeDiscountCode(codeInput)
    if (typed) return checkCode(typed)
    setCode(null)
    setCodeError('codeInvalid')
  }
  // A code from the link is checked once on arrival.
  useEffect(() => {
    if (initialCode) checkCode(initialCode)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const input =
    'min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2 text-base uppercase placeholder:normal-case placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary aria-invalid:border-[var(--error-text)]'

  return (
    <div
      // Interactive once React has attached (tests wait for it).
      ref={(element) => element?.setAttribute('data-order-ready', '')}
      className="py-8 pb-16"
    >
      <nav aria-label={products('breadcrumb')} className="text-sm text-muted">
        <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <li>
            <Link href="/products" className="hover:text-foreground">
              {products('overview')}
            </Link>
          </li>
          <li aria-hidden="true" className="text-primary/70">
            /
          </li>
          <li>
            <Link href={productPath(offer.slug)} className="hover:text-foreground">
              {offer.title}
            </Link>
          </li>
          <li aria-hidden="true" className="text-primary/70">
            /
          </li>
          <li aria-current="page" className="text-foreground/80">
            {t('title')}
          </li>
        </ol>
      </nav>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
        {t('heading', { product: offer.title })}
      </h1>
      <p className="mt-3 max-w-2xl text-lg text-muted">{t('intro')}</p>
      {months > 0 && (
        <div className="mt-8">
          <FreeTrial title={t('trial', { months })}>
            {t(offer.needsSetup ? 'trialBannerSetup' : 'trialBanner')}
          </FreeTrial>
        </div>
      )}

      <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <fieldset>
            <legend className="text-lg font-semibold tracking-tight">{t('packages')}</legend>
            <div className="mt-4 grid gap-3">
              {offer.packages.map((option) => (
                <label
                  key={option.id}
                  data-package={option.id}
                  className="flex cursor-pointer items-start gap-4 rounded-2xl border border-border bg-surface p-4 transition-colors hover:border-foreground/30 has-checked:border-primary has-checked:bg-accent has-checked:ring-1 has-checked:ring-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary motion-reduce:transition-none sm:p-5"
                >
                  <input
                    type="radio"
                    name="chosen-package"
                    value={option.id}
                    checked={option.id === entry.id}
                    onChange={() => choose(option)}
                    className="mt-1 size-4 shrink-0 accent-primary outline-none"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <span className="font-semibold">{option.name}</span>
                      <span className="tabular-nums">
                        <span className="text-lg font-semibold">{euros(option.price)}</span>{' '}
                        <span className="text-sm text-muted">
                          {products(option.billing === 'monthly' ? 'perMonth' : 'once')}
                        </span>
                      </span>
                    </span>
                    {option.description && (
                      <span className="mt-1 block text-sm leading-relaxed text-muted">
                        {option.description}
                      </span>
                    )}
                    {option.includes.length > 0 && (
                      <span className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
                        {option.includes.map((point) => (
                          <span key={point} className="flex gap-2">
                            <span aria-hidden="true" className="text-primary">
                              ✓
                            </span>
                            {point}
                          </span>
                        ))}
                      </span>
                    )}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {offer.nextSteps && (
            <section
              aria-labelledby="order-next"
              className="mt-8 rounded-2xl border border-border bg-tint p-5 sm:p-6"
            >
              <h2 id="order-next" className="font-semibold tracking-tight">
                {t('nextTitle')}
              </h2>
              <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-muted">
                {offer.nextSteps}
              </p>
            </section>
          )}
        </div>

        <div className="min-w-0 lg:sticky lg:top-[calc(var(--navbar-height)+1.5rem)] lg:self-start">
          <section
            id="order-summary"
            aria-labelledby="order-summary-title"
            className="rounded-3xl border border-border bg-surface p-5 sm:p-6"
          >
            <h2
              id="order-summary-title"
              className="text-xs font-semibold tracking-wide text-muted uppercase"
            >
              {t('summary')}
            </h2>
            <dl className="mt-3 space-y-1.5 text-sm" aria-live="polite">
              <div className="flex justify-between gap-4">
                <dt>{entry.name}</dt>
                <dd className="tabular-nums">{euros(entry.price)}</dd>
              </div>
              {discount > 0 && active?.kind === 'discount' && (
                <div className="flex justify-between gap-4 text-primary">
                  <dt>{t('discountLine', { code: active.code, percent: active.percent })}</dt>
                  <dd className="tabular-nums">−{euros(discount)}</dd>
                </div>
              )}
              {offer.vatRate > 0 && (
                <div className="flex justify-between gap-4 text-muted">
                  <dt>{t('vatLine', { rate: offer.vatRate })}</dt>
                  <dd className="tabular-nums">{euros(total - net)}</dd>
                </div>
              )}
              {months > 0 ? (
                <>
                  <div className="flex justify-between gap-4 border-t border-border pt-3 text-base font-semibold">
                    <dt>{t('freeNow')}</dt>
                    <dd className="tabular-nums">{euros(0)}</dd>
                  </div>
                  <div
                    className="flex justify-between gap-4 rounded-xl bg-accent px-3 py-2 font-semibold text-primary"
                    data-trial={months}
                  >
                    <dt>{t('trial', { months })}</dt>
                    <dd aria-hidden="true">✓</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt>{t('afterTrial')}</dt>
                    <dd className="font-semibold tabular-nums">{euros(total)}</dd>
                  </div>
                </>
              ) : (
                <div className="flex justify-between gap-4 border-t border-border pt-3 text-base font-semibold">
                  <dt>{t(monthly ? 'monthlyTotal' : 'total')}</dt>
                  <dd className="tabular-nums">{euros(total)}</dd>
                </div>
              )}
            </dl>
            <p className="mt-3 text-xs leading-relaxed text-muted">
              {monthly
                ? months > 0
                  ? t(offer.needsSetup ? 'trialSetupNote' : 'trialNote')
                  : `${t('noTrialNote')} ${t('cancelNote')}`
                : entry.days > 0 && t('readyNote', { days: entry.days })}
            </p>
            {offer.priceNote && <p className="mt-2 text-xs text-muted">{offer.priceNote}</p>}

            {!trialUsed && (
              <div data-order-code="" className="mt-4 border-t border-border pt-4">
                <label
                  htmlFor="order-code"
                  className="text-xs font-semibold tracking-wide text-muted uppercase"
                >
                  {t('codeTitle')}
                </label>
                {active ? (
                  <div className="mt-2 flex items-start justify-between gap-3 rounded-xl bg-accent px-3 py-2.5 text-sm">
                    <p>
                      <span className="font-semibold">{active.code}</span>
                      <span className="mt-0.5 block text-xs text-muted">
                        {active.kind === 'trial'
                          ? t('codeTrial', { months: active.months })
                          : t('codeDiscount', { percent: active.percent })}
                      </span>
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setCode(null)
                        setCodeInput('')
                        remember(entry.id, null)
                      }}
                      className="shrink-0 cursor-pointer font-medium underline underline-offset-2 hover:text-primary"
                    >
                      {t('codeRemove')}
                    </button>
                  </div>
                ) : (
                  <div className="mt-2 flex gap-2">
                    <input
                      id="order-code"
                      value={codeInput}
                      onChange={(event) => {
                        setCodeInput(event.target.value)
                        setCodeError(null)
                      }}
                      onKeyDown={(event) => {
                        if (event.key !== 'Enter') return
                        event.preventDefault()
                        applyCode()
                      }}
                      maxLength={24}
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      placeholder={t('codePlaceholder')}
                      aria-invalid={codeError ? true : undefined}
                      aria-describedby={codeError ? 'order-code-error' : undefined}
                      className={input}
                    />
                    <button
                      type="button"
                      onClick={() => applyCode()}
                      disabled={checking || !codeInput.trim()}
                      className={`${buttonClass('secondary')} shrink-0 disabled:opacity-60`}
                    >
                      {t(checking ? 'codeChecking' : 'codeApply')}
                    </button>
                  </div>
                )}
                {codeError && (
                  <p
                    id="order-code-error"
                    role="alert"
                    className="mt-2 text-sm text-[var(--error-text)]"
                  >
                    {t(`errors.${codeError}`)}
                  </p>
                )}
              </div>
            )}

            {signedIn === false ? (
              <div className="mt-5 rounded-2xl bg-accent p-4" data-sign-in-step="">
                <p className="font-semibold">{t('signInTitle')}</p>
                <p className="mt-1 text-sm text-muted">{t('signInBody')}</p>
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  <Link
                    href={{ pathname: '/login', query: { next: returnPath } }}
                    className={`${buttonClass('primary')} py-3`}
                  >
                    {t('signIn')}
                  </Link>
                  <Link
                    href={{ pathname: '/signup', query: { next: returnPath } }}
                    className={`${buttonClass('secondary')} py-3`}
                  >
                    {t('createAccount')}
                  </Link>
                </div>
              </div>
            ) : (
              <form
                action={formAction}
                onSubmit={() => trackEvent('checkout_started')}
                className="mt-5"
              >
                <input type="hidden" name="package" value={entry.id} />
                <input type="hidden" name="code" value={active?.code ?? ''} />
                <input type="hidden" name="price" value={total} />
                <input type="hidden" name="trial" value={months} />
                <label className="flex cursor-pointer gap-2.5 text-sm">
                  <input
                    type="checkbox"
                    name="terms"
                    value="accepted"
                    required
                    className="mt-0.5 size-4 shrink-0 accent-primary"
                  />
                  <span>
                    {t.rich('terms', {
                      link: (chunks) => (
                        <Link
                          href="/terms"
                          target="_blank"
                          className="font-medium underline underline-offset-2"
                        >
                          {chunks}
                        </Link>
                      ),
                    })}
                    {monthly && (
                      <span className="mt-1 block text-muted">
                        {t(months > 0 ? 'consent' : 'consentNow', { amount: euros(total) })}
                      </span>
                    )}
                  </span>
                </label>
                {state.error && !state.error.startsWith('code') && (
                  <p role="alert" className="mt-3 text-sm text-[var(--error-text)]">
                    {t(`errors.${state.error}`)}{' '}
                    {state.error === 'alreadySubscribed' && (
                      <Link href="/account/products" className="underline underline-offset-2">
                        {t('toAccount')}
                      </Link>
                    )}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={pending}
                  className={`mt-4 w-full ${buttonClass('primary')} py-3 disabled:opacity-60`}
                >
                  {t(pending ? 'redirecting' : 'continue')}
                </button>
              </form>
            )}
            <p className="mt-3 text-xs leading-relaxed text-muted">{t('stripeNote')}</p>
          </section>
        </div>
      </div>
    </div>
  )
}
