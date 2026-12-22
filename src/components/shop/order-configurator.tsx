'use client'

import { useLocale, useTranslations } from 'next-intl'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import {
  Fragment,
  Suspense,
  useActionState,
  useEffect,
  useMemo,
  useState,
  useTransition,
  type FormEvent,
} from 'react'

import { buttonClass } from '@/components/site/cms-link'
import { useCustomerStatus } from '@/components/site/use-customer-session'
import { Link } from '@/i18n/navigation'
import { orderPath, servicePath } from '@/lib/pages'
import { previewDiscountCode } from '@/lib/shop/actions'
import type { CheckoutError, CheckoutState } from '@/lib/shop/checkout-state'
import { normalizeDiscountCode, type DiscountTerms } from '@/lib/shop/discount'
import { formatEuros } from '@/lib/shop/money'
import { displayConfig, type OrderPageData, type OrderPageQuestion } from '@/lib/shop/order-page'
import {
  answersParam,
  hostingPrices,
  parseAnswers,
  parseExtraIds,
  parseMaintenancePlan,
  quoteMaintenance,
  quoteOrder,
  unansweredQuestions,
  vatFor,
} from '@/lib/shop/pricing'
import {
  readSavedAnswers,
  readSavedPlan,
  readSelection,
  saveSelection,
} from '@/lib/shop/saved-selection'
import type { Answers, MaintenanceConfig, MaintenancePlan, RecurringPrice } from '@/lib/shop/types'
import { trackEvent } from '@/lib/statistics/track'
import { ExtraIcon } from './extra-icons'
import { ExtraPreview } from './extra-preview'
import { MaintenanceChoice } from './maintenance-choice'
import { OrderQuestions } from './order-questions'
import { OrderSwitch } from './order-switch'
import { StepNumber, stepTitleClass } from './step-heading'

type Props = {
  data: OrderPageData
  action: (state: CheckoutState, form: FormData) => Promise<CheckoutState>
}

/** Reads the selection from the URL so the page itself stays static and cached. */
export function OrderConfigurator(props: Props) {
  return (
    <Suspense
      fallback={
        <Configurator
          {...props}
          initial={[]}
          initialPlan="none"
          initialAnswers={{}}
          initialCode=""
          fromUrl
        />
      }
    >
      <ConfiguratorFromUrl {...props} />
    </Suspense>
  )
}

/** A plan the service offers, otherwise "none" (for example after the owner removed a plan). */
const offeredPlan = (plan: MaintenancePlan, maintenance: MaintenanceConfig): MaintenancePlan =>
  (plan === 'basic' && maintenance.basic === null) || (plan === 'plus' && maintenance.plus === null)
    ? 'none'
    : plan

/** Answers to questions the page still asks, in question order (stale or tampered ones dropped). */
function knownAnswers(answers: Answers, questions: OrderPageQuestion[]): Answers {
  return Object.fromEntries(
    questions.flatMap((question) =>
      Object.hasOwn(answers, question.id) &&
      question.answers.some((answer) => answer.id === answers[question.id])
        ? [[question.id, answers[question.id]]]
        : [],
    ),
  )
}

function ConfiguratorFromUrl(props: Props) {
  const params = useSearchParams()
  const known = new Set(props.data.extras.map((extra) => extra.id))
  const initial = parseExtraIds(params.get('extras')).filter((id) => known.has(id))
  const initialPlan = offeredPlan(
    parseMaintenancePlan(params.get('maintenance')),
    props.data.maintenance,
  )
  const initialAnswers = knownAnswers(parseAnswers(params.get('answers')), props.data.questions)
  return (
    <Configurator
      {...props}
      initial={initial}
      initialPlan={initialPlan}
      initialAnswers={initialAnswers}
      initialCode={normalizeDiscountCode(params.get('code')) ?? ''}
      fromUrl={params.has('extras') || params.has('maintenance') || params.has('answers')}
    />
  )
}

function Configurator({
  data,
  action,
  initial,
  initialPlan,
  initialAnswers,
  initialCode,
  fromUrl,
}: Props & {
  initial: string[]
  initialPlan: MaintenancePlan
  initialAnswers: Answers
  /** A discount code from the link (`?code=`), checked with the server on arrival. */
  initialCode: string
  fromUrl: boolean
}) {
  const t = useTranslations('Shop')
  const services = useTranslations('Services')
  const locale = useLocale() === 'de' ? 'de' : 'en'
  const [state, formAction, pending] = useActionState(action, {})
  const [chosen, setSelected] = useState<string[]>(initial)
  const [chosenPlan, setPlan] = useState<MaintenancePlan>(initialPlan)
  const [chosenAnswers, setAnswers] = useState<Answers>(initialAnswers)
  // Questions the customer tried to skip, marked until answered.
  const [flagged, setMissing] = useState<string[]>([])
  const router = useRouter()
  // After a refresh with a changed offer, drop extras that no longer exist.
  const selected = chosen.filter((id) => data.extras.some((extra) => extra.id === id))
  // The same for answers and the plan: a refresh keeps this state, so choices the service no
  // longer offers must be dropped here, or the page would price (and fail on) them.
  const answers = knownAnswers(chosenAnswers, data.questions)
  const plan = offeredPlan(chosenPlan, data.maintenance)
  const missing = flagged.filter((id) => data.questions.some((question) => question.id === id))
  // A checked discount code (display only: checkout checks and prices it again).
  const [discount, setDiscount] = useState<DiscountTerms | null>(null)
  const [codeInput, setCodeInput] = useState(initialCode)
  const [codeError, setCodeError] = useState<CheckoutError | null>(null)
  const [checkingCode, startCodeCheck] = useTransition()
  const discountError = state.error?.startsWith('discount') ? state.error : undefined
  useEffect(() => {
    // The owner changed this offer: load the current prices and extras.
    if (state.error === 'offerChanged') router.refresh()
    // Checkout refused the code (it ended or was used meanwhile): show the price without it.
    if (discountError) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reacting to the server's answer
      setDiscount(null)
      setCodeError(discountError)
      replaceCodeInUrl(null)
    }
  }, [state, router, discountError])
  const [focused, setFocused] = useState<string | undefined>(initial[0] ?? data.extras[0]?.id)
  // null while the session check runs, so signed-in customers never see the sign-in step flash.
  const signedIn = useCustomerStatus(usePathname())

  // Without `?extras=` in the link, bring back what this browser saved for this service.
  useEffect(() => {
    if (fromUrl) return
    const saved = readSelection(
      data.slug,
      data.extras.map((extra) => extra.id),
    )
    const savedPlan = offeredPlan(readSavedPlan(data.slug), data.maintenance)
    const savedAnswers = knownAnswers(readSavedAnswers(data.slug), data.questions)
    if (!saved.length && savedPlan === 'none' && !Object.keys(savedAnswers).length) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring from browser storage after hydration
    setSelected(saved)
    setPlan(savedPlan)
    setAnswers(savedAnswers)
    if (saved.length) setFocused(saved[0])
    replaceSelectionInUrl(saved, savedPlan, savedAnswers)
    // Only on arrival; later changes are saved below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // A code from the link is checked once on arrival.
  useEffect(() => {
    if (initialCode) applyCode(initialCode)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const config = useMemo(() => displayConfig(data), [data])
  const quote = quoteOrder(config, selected, data.vatRate, answers, discount)
  const answersValue = answersParam(answers)
  const euros = (cents: number) => formatEuros(cents, locale)
  const focusedExtra = data.extras.find((extra) => extra.id === focused)
  const extrasParam = quote.lines
    .flatMap((line) => (line.kind === 'extra' && line.id ? [line.id] : []))
    .join(',')
  // Display only: the server prices the plan again from the published service.
  const maintenanceQuote = quoteMaintenance(config, selected, plan)
  const hosting = hostingPrices(quote.answers)
  const monthlyNet = (maintenanceQuote?.monthly ?? 0) + hosting.monthly
  const monthlyGross = monthlyNet + vatFor(monthlyNet, data.vatRate)
  const authorization = hosting.monthly
    ? maintenanceQuote
      ? 'combinedAuthorization'
      : 'hostingAuthorization'
    : 'maintenanceAuthorization'
  const basicMonthly =
    data.maintenance.basic === null ? null : quoteMaintenance(config, selected, 'basic')!.monthly
  const addOns = data.extras.filter(
    (extra) => selected.includes(extra.id) && extra.maintenanceSurcharge > 0,
  )
  const planTitle =
    plan === 'plus' ? t('maintenancePlus') : plan === 'basic' ? t('maintenanceBasic') : ''
  // Where sign-in and sign-up send the customer back to, with this exact selection.
  const returnQuery = [
    ...(extrasParam ? [`extras=${extrasParam}`] : []),
    ...(plan !== 'none' ? [`maintenance=${plan}`] : []),
    ...(answersValue ? [`answers=${answersValue}`] : []),
    ...(discount ? [`code=${encodeURIComponent(discount.code)}`] : []),
  ].join('&')
  const returnPath = `${orderPath(data.slug)}${returnQuery ? `?${returnQuery}` : ''}`

  useEffect(() => {
    saveSelection(
      data.slug,
      extrasParam ? extrasParam.split(',') : [],
      undefined,
      plan,
      parseAnswers(answersValue),
    )
  }, [data.slug, extrasParam, plan, answersValue])

  function replaceSelectionInUrl(ids: string[], nextPlan: MaintenancePlan, nextAnswers: Answers) {
    const url = new URL(window.location.href)
    if (ids.length) url.searchParams.set('extras', ids.join(','))
    else url.searchParams.delete('extras')
    if (nextPlan !== 'none') url.searchParams.set('maintenance', nextPlan)
    else url.searchParams.delete('maintenance')
    const pairs = answersParam(nextAnswers)
    if (pairs) url.searchParams.set('answers', pairs)
    else url.searchParams.delete('answers')
    window.history.replaceState(null, '', url)
  }

  function replaceCodeInUrl(code: string | null) {
    const url = new URL(window.location.href)
    if (code) url.searchParams.set('code', code)
    else url.searchParams.delete('code')
    window.history.replaceState(null, '', url)
  }

  function applyCode(value = codeInput) {
    const code = normalizeDiscountCode(value)
    if (!code) {
      setDiscount(null)
      setCodeError('discountInvalid')
      return
    }
    startCodeCheck(async () => {
      const result = await previewDiscountCode(code).catch(() => null)
      if (result?.ok) {
        setDiscount({ code: result.code, percent: result.percent, maxAmount: result.maxAmount })
        setCodeInput(result.code)
        setCodeError(null)
        replaceCodeInUrl(result.code)
      } else {
        setDiscount(null)
        setCodeError(result?.error ?? 'unavailable')
        replaceCodeInUrl(null)
      }
    })
  }

  function removeCode() {
    setDiscount(null)
    setCodeInput('')
    setCodeError(null)
    replaceCodeInUrl(null)
  }

  function choosePlan(nextPlan: MaintenancePlan) {
    setPlan(nextPlan)
    replaceSelectionInUrl(selected, nextPlan, answers)
  }

  function chooseAnswer(questionId: string, answerId: string) {
    const next = knownAnswers({ ...answers, [questionId]: answerId }, data.questions)
    setAnswers(next)
    setMissing((open) => open.filter((id) => id !== questionId))
    replaceSelectionInUrl(selected, plan, next)
  }

  // Step 1 must be answered first: point there instead of starting the payment.
  function checkAnswers(event: FormEvent<HTMLFormElement>) {
    const open = unansweredQuestions(config, answers)
    if (!open.length) {
      trackEvent('checkout_started')
      return
    }
    event.preventDefault()
    setMissing(open)
    document
      .querySelector<HTMLInputElement>(`[data-question-id="${open[0]}"] input[type="radio"]`)
      ?.focus()
  }

  function toggle(id: string) {
    const next =
      selected.includes(id) && focused === id
        ? selected.filter((entry) => entry !== id)
        : selected.includes(id)
          ? selected
          : [...selected, id]
    setSelected(next)
    setFocused(id)
    replaceSelectionInUrl(
      data.extras.filter((extra) => next.includes(extra.id)).map((extra) => extra.id),
      plan,
      answers,
    )
  }

  // Numbered steps, skipping the ones this service doesn't have.
  const offersMaintenance = data.maintenance.basic !== null || data.maintenance.plus !== null
  let steps = 0
  const projectStep = data.questions.length ? ++steps : 0
  const extrasStep = data.extras.length ? ++steps : 0
  const maintenanceStep = offersMaintenance ? ++steps : 0
  // Billed after launch, never part of this payment.
  const recurring = quote.answers.flatMap((answer) =>
    answer.recurring ? [{ id: answer.answerId, label: answer.label, price: answer.recurring }] : [],
  )
  const recurringPrice = (price: RecurringPrice) =>
    t(price.interval === 'year' ? 'perYear' : 'perMonth', { price: euros(price.amount) })

  const dueNow = quote.depositPercent
    ? quote.depositNet + vatFor(quote.depositNet, quote.vatRate)
    : quote.total

  return (
    <div
      // Marks the configurator as interactive once React has attached (tests wait for it, since
      // a click before hydration would be lost).
      ref={(element) => element?.setAttribute('data-order-ready', '')}
      className="py-8 pb-28 lg:pb-16"
    >
      {/* The order page lives under its service: Services / <service> / Order. */}
      <nav aria-label={services('breadcrumb')} className="text-sm text-muted">
        <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <li>
            <Link href="/services" className="hover:text-foreground">
              {services('overview')}
            </Link>
          </li>
          <li aria-hidden="true" className="text-primary/70">
            /
          </li>
          <li>
            <Link href={servicePath(data.slug)} className="hover:text-foreground">
              {data.title}
            </Link>
          </li>
          <li aria-hidden="true" className="text-primary/70">
            /
          </li>
          <li aria-current="page" className="text-foreground/80">
            {t('orderTitle')}
          </li>
        </ol>
      </nav>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
        {t('heading', { service: data.title })}
      </h1>
      <OrderSwitch slug={data.slug} current="order" />
      <p className="mt-3 max-w-2xl text-lg text-muted">{t('intro')}</p>

      {/* grid-cols-1 lets the column shrink below its content's width on 320px phones. */}
      <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div>
          <section aria-labelledby="base-package" className="rounded-3xl bg-accent p-6">
            <p className="text-xs font-semibold tracking-wide text-primary uppercase">
              {t('basePackage')}
            </p>
            <div className="mt-1 flex items-baseline justify-between gap-4">
              <h2 id="base-package" className="text-xl font-semibold">
                {data.base.name}
              </h2>
              <span className="text-xl font-semibold tabular-nums">{euros(data.base.price)}</span>
            </div>
            {data.base.description && (
              <p className="mt-2 text-sm leading-relaxed text-muted">{data.base.description}</p>
            )}
            {data.base.includes.length > 0 && (
              <ul className="mt-4 grid gap-1.5 text-sm sm:grid-cols-2">
                {data.base.includes.map((item) => (
                  <li key={item} className="flex gap-2">
                    <span aria-hidden="true" className="text-primary">
                      ✓
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 text-sm text-muted">{t('baseDays', { days: data.base.days })}</p>
          </section>

          <OrderQuestions
            questions={data.questions}
            answers={answers}
            onChange={chooseAnswer}
            euros={euros}
            step={projectStep}
            missing={missing}
          />

          {data.extras.length > 0 && (
            <section aria-labelledby="extras-title" className="mt-10">
              <h2 id="extras-title" data-step="" className={stepTitleClass}>
                <StepNumber step={extrasStep} />
                {t('extrasTitle')}
              </h2>
              <ul className="mt-3 space-y-3">
                {data.extras.map((extra) => {
                  const on = selected.includes(extra.id)
                  const isFocused = focused === extra.id
                  return (
                    <li key={extra.id}>
                      <button
                        type="button"
                        aria-pressed={on}
                        aria-controls="extra-preview"
                        onClick={() => toggle(extra.id)}
                        className={`flex w-full cursor-pointer items-start gap-4 rounded-2xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none ${
                          on
                            ? 'border-primary bg-accent ring-1 ring-primary'
                            : 'border-border bg-surface hover:border-foreground/30'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border text-xs ${
                            on
                              ? 'border-primary bg-primary text-primary-foreground'
                              : 'border-muted text-transparent'
                          }`}
                        >
                          ✓
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-3">
                            <span className="font-semibold">{extra.title}</span>
                            <span className="font-semibold tabular-nums">
                              {t('extraPrice', { price: euros(extra.price) })}
                            </span>
                          </span>
                          {extra.summary && (
                            <span className="mt-0.5 block text-sm text-muted">{extra.summary}</span>
                          )}
                          {extra.days > 0 && (
                            <span className="mt-1 block text-xs text-muted">
                              {t('extraDays', { days: extra.days })}
                            </span>
                          )}
                        </span>
                        <span aria-hidden="true" className="hidden text-muted sm:block">
                          <ExtraIcon name={extra.icon} size={20} />
                        </span>
                      </button>
                      {isFocused && (
                        <div className="mt-2 overflow-hidden rounded-2xl border border-border bg-surface lg:hidden">
                          <ExtraPreview extra={extra} />
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          )}

          <MaintenanceChoice
            maintenance={data.maintenance}
            basicMonthly={basicMonthly}
            addOns={addOns}
            plan={plan}
            onChange={choosePlan}
            euros={euros}
            step={maintenanceStep}
          />
        </div>

        <div className="lg:sticky lg:top-[calc(var(--navbar-height)+1.5rem)] lg:self-start">
          {data.extras.length > 0 && (
            <section
              id="extra-preview"
              aria-label={t('previewLabel')}
              aria-live="polite"
              className="mb-4 hidden overflow-hidden rounded-3xl border border-border bg-surface lg:block"
            >
              <ExtraPreview extra={focusedExtra} />
            </section>
          )}

          <section
            id="order-summary"
            aria-label={t('summaryLabel')}
            className="rounded-3xl border border-border bg-surface p-5"
          >
            <h2 className="text-xs font-semibold tracking-wide text-muted uppercase">
              {t('summaryLabel')}
            </h2>
            <dl className="mt-3 space-y-1.5 text-sm">
              {quote.lines.map((line) => (
                <div key={`${line.kind}-${line.id}`} className="flex justify-between gap-4">
                  <dt className={line.kind === 'base' ? undefined : 'text-muted'}>
                    {line.kind === 'base' ? line.title : `+ ${line.title}`}
                  </dt>
                  <dd className="tabular-nums">{euros(line.net)}</dd>
                </div>
              ))}
              {quote.discount && quote.discount.amount > 0 && (
                <div data-discount-line="" className="flex justify-between gap-4 text-primary">
                  <dt>
                    {t('discountLine', {
                      code: quote.discount.code,
                      percent: quote.discount.percent,
                    })}
                  </dt>
                  <dd className="tabular-nums">−{euros(quote.discount.amount)}</dd>
                </div>
              )}
              {quote.vat > 0 && (
                <div className="flex justify-between gap-4 text-muted">
                  <dt>{t('vatLine', { rate: quote.vatRate })}</dt>
                  <dd className="tabular-nums">{euros(quote.vat)}</dd>
                </div>
              )}
            </dl>
            <dl className="mt-3 space-y-1.5 border-t border-border pt-3 text-sm">
              <div className="flex justify-between gap-4 text-base font-semibold">
                <dt>{t('total')}</dt>
                <dd className="tabular-nums">{euros(quote.total)}</dd>
              </div>
              {quote.depositPercent > 0 && (
                <div className="flex justify-between gap-4">
                  <dt>{t('dueNow', { percent: quote.depositPercent })}</dt>
                  <dd className="font-semibold tabular-nums">{euros(dueNow)}</dd>
                </div>
              )}
              <div className="flex justify-between gap-4 text-muted">
                <dt>{t('estimatedDelivery')}</dt>
                <dd>{t('deliveryDays', { days: quote.deliveryDays })}</dd>
              </div>
            </dl>
            {quote.depositPercent > 0 && <p className="mt-2 text-xs text-muted">{t('dueLater')}</p>}
            {(recurring.length > 0 || maintenanceQuote) && (
              <div data-after-launch="" className="mt-3 rounded-2xl bg-accent p-3 text-sm">
                <p className="text-xs font-semibold tracking-wide text-muted uppercase">
                  {t('afterLaunch')}
                </p>
                <dl className="mt-1.5 space-y-1">
                  {recurring.map((item) => (
                    <div key={item.id} className="flex justify-between gap-4">
                      <dt>{item.label}</dt>
                      <dd className="shrink-0 font-semibold tabular-nums">
                        {recurringPrice(item.price)}
                      </dd>
                    </div>
                  ))}
                  {maintenanceQuote && (
                    <div data-maintenance-summary="" className="flex justify-between gap-4">
                      <dt>{t('maintenanceSummary', { plan: planTitle })}</dt>
                      <dd className="shrink-0 font-semibold tabular-nums">
                        {t('perMonth', { price: euros(maintenanceQuote.monthly) })}
                      </dd>
                    </div>
                  )}
                  {hosting.monthly > 0 && (
                    <div className="flex justify-between gap-4 border-t border-border pt-1.5">
                      <dt>
                        {t(data.vatRate ? 'monthlySubscriptionWithVat' : 'monthlySubscription')}
                      </dt>
                      <dd className="shrink-0 font-semibold tabular-nums">
                        {t('perMonth', { price: euros(monthlyGross) })}
                      </dd>
                    </div>
                  )}
                </dl>
                <p className="mt-1.5 text-xs text-muted">
                  {t('afterLaunchNote')}
                  {quote.vatRate > 0 && ` ${t('vatPlus', { rate: quote.vatRate })}`}
                </p>
                {hosting.yearly > 0 && (
                  <p className="mt-1 text-xs text-muted">{t('annualHostingNote')}</p>
                )}
              </div>
            )}
            {data.priceNote && <p className="mt-2 text-xs text-muted">{data.priceNote}</p>}

            <div data-discount-code="" className="mt-4 border-t border-border pt-4">
              <label
                htmlFor="discount-code"
                className="text-xs font-semibold tracking-wide text-muted uppercase"
              >
                {t('discountTitle')}
              </label>
              {discount ? (
                <div className="mt-2 flex items-start justify-between gap-3 rounded-xl bg-accent px-3 py-2.5 text-sm">
                  <p>
                    <span className="font-semibold">{discount.code}</span>
                    <span className="mt-0.5 block text-xs text-muted">
                      {discount.maxAmount === null
                        ? t('discountNote', { percent: discount.percent })
                        : t('discountCapNote', {
                            percent: discount.percent,
                            amount: euros(discount.maxAmount),
                          })}
                    </span>
                  </p>
                  <button
                    type="button"
                    onClick={removeCode}
                    className="shrink-0 cursor-pointer font-medium underline underline-offset-2 hover:text-primary"
                  >
                    {t('discountRemove')}
                  </button>
                </div>
              ) : (
                <div className="mt-2 flex gap-2">
                  <input
                    id="discount-code"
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
                    placeholder={t('discountPlaceholder')}
                    aria-invalid={codeError ? true : undefined}
                    aria-describedby={codeError ? 'discount-code-error' : undefined}
                    className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm uppercase placeholder:normal-case placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary aria-invalid:border-[var(--error-text)]"
                  />
                  <button
                    type="button"
                    onClick={() => applyCode()}
                    disabled={checkingCode || !codeInput.trim()}
                    className={`${buttonClass('secondary')} shrink-0 disabled:opacity-60`}
                  >
                    {checkingCode ? t('discountChecking') : t('discountApply')}
                  </button>
                </div>
              )}
              {codeError && (
                <p
                  id="discount-code-error"
                  role="alert"
                  className="mt-2 text-sm text-[var(--error-text)]"
                >
                  {t(`errors.${codeError}`)}
                </p>
              )}
            </div>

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
              <form action={formAction} onSubmit={checkAnswers} className="mt-5">
                <input type="hidden" name="extras" value={extrasParam} />
                <input type="hidden" name="maintenance" value={plan} />
                <input type="hidden" name="answers" value={answersValue} />
                <input type="hidden" name="discountCode" value={discount?.code ?? ''} />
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
                  </span>
                </label>
                {monthlyGross > 0 && (
                  <label className="mt-4 flex cursor-pointer gap-2.5 rounded-xl border border-border p-3 text-sm">
                    <input type="hidden" name="maintenanceAmount" value={monthlyGross} />
                    <input
                      key={`${plan}-${hosting.monthly}-${monthlyGross}`}
                      type="checkbox"
                      name="maintenanceAuthorization"
                      value="yes"
                      className="mt-0.5 size-4 shrink-0 accent-primary"
                    />
                    <span>{t(authorization, { amount: euros(monthlyGross) })}</span>
                  </label>
                )}
                {missing.length > 0 && (
                  <p role="alert" className="mt-3 text-sm text-[var(--error-text)]">
                    {t('answerQuestionsFirst')}
                  </p>
                )}
                {state.error && !discountError && (
                  <p role="alert" className="mt-3 text-sm text-[var(--error-text)]">
                    {t(`errors.${state.error}`)}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={pending}
                  className={`mt-4 w-full ${buttonClass('primary')} py-3 disabled:opacity-60`}
                >
                  {pending ? t('redirecting') : t('continue')}
                </button>
              </form>
            )}
            <p className="mt-3 flex gap-2 text-xs leading-relaxed text-muted">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                width="14"
                height="14"
                className="mt-0.5 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z" />
              </svg>
              <span>{t('stripeNote')}</span>
            </p>
          </section>
        </div>
      </div>

      <div
        data-order-summary-bar=""
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur lg:hidden"
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <div>
            <p className="text-xs text-muted">{t('total')}</p>
            <p className="text-lg font-semibold tabular-nums">
              {quote.depositPercent > 0 ? (
                <Fragment>
                  {euros(dueNow)}{' '}
                  <span className="text-xs font-normal text-muted">/ {euros(quote.total)}</span>
                </Fragment>
              ) : (
                euros(quote.total)
              )}
            </p>
          </div>
          <a href="#order-summary" className={buttonClass('primary')}>
            {t('reviewOrder')}
          </a>
        </div>
      </div>
    </div>
  )
}
