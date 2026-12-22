'use client'

import { useTranslations } from 'next-intl'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useActionState, useEffect, useState, type FormEvent } from 'react'

import { buttonClass } from '@/components/site/cms-link'
import { useCustomerStatus } from '@/components/site/use-customer-session'
import { Link } from '@/i18n/navigation'
import { quoteSelectionPath, servicePath } from '@/lib/pages'
import type { OrderPageQuestion } from '@/lib/shop/order-page'
import { answersParam, parseAnswers } from '@/lib/shop/pricing'
import type { QuoteRequestState } from '@/lib/shop/quote-actions'
import { cleanDescription, DESCRIPTION_MAX, DESCRIPTION_MIN } from '@/lib/shop/quote-description'
import { readQuoteDraft, saveQuoteDraft } from '@/lib/shop/quote-draft'
import type { QuotePageData } from '@/lib/shop/quote-page'
import { readSavedAnswers, saveAnswers } from '@/lib/shop/saved-selection'
import type { Answers } from '@/lib/shop/types'
import { quoteSubmitting } from '@/lib/statistics/track'
import { OrderQuestions } from './order-questions'
import { OrderSwitch } from './order-switch'
import { StepNumber, stepTitleClass } from './step-heading'

type Props = {
  data: QuotePageData
  action: (state: QuoteRequestState, form: FormData) => Promise<QuoteRequestState>
}

/** Reads the answers from the URL so the page itself stays static and cached. */
export function QuoteForm(props: Props) {
  return (
    <Suspense fallback={<Form {...props} initialAnswers={{}} fromUrl />}>
      <FormFromUrl {...props} />
    </Suspense>
  )
}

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

function FormFromUrl(props: Props) {
  const params = useSearchParams()
  return (
    <Form
      {...props}
      initialAnswers={knownAnswers(parseAnswers(params.get('answers')), props.data.questions)}
      fromUrl={params.has('answers')}
    />
  )
}

function Form({
  data,
  action,
  initialAnswers,
  fromUrl,
}: Props & { initialAnswers: Answers; fromUrl: boolean }) {
  const t = useTranslations('Quote')
  const shop = useTranslations('Shop')
  const services = useTranslations('Services')
  const [state, formAction, pending] = useActionState(action, {})
  const [chosenAnswers, setAnswers] = useState<Answers>(initialAnswers)
  // Questions the customer tried to skip, marked until answered.
  const [flagged, setMissing] = useState<string[]>([])
  const [text, setText] = useState('')
  // Set once the customer tried to send, so "too short" shows only then, not while typing.
  const [tried, setTried] = useState(false)
  const router = useRouter()
  // null while the session check runs, so signed-in customers never see the sign-in step flash.
  const signedIn = useCustomerStatus(usePathname())
  // A refresh keeps this state, so answers the service no longer offers are dropped here.
  const answers = knownAnswers(chosenAnswers, data.questions)
  const missing = flagged.filter((id) => data.questions.some((question) => question.id === id))
  // Counted like the server counts it: the cleaned text's JavaScript length.
  const length = cleanDescription(text).length
  const tooShort = length < DESCRIPTION_MIN
  const tooLong = length > DESCRIPTION_MAX
  const lengthStatus = tooLong
    ? t('tooLong', { max: DESCRIPTION_MAX })
    : tried && tooShort
      ? t('tooShort', { min: DESCRIPTION_MIN })
      : ''

  useEffect(() => {
    // The owner changed the questions: load the current ones.
    if (state.error === 'offerChanged') router.refresh()
  }, [state, router])

  // On arrival, bring back the text typed before a sign-in, and the saved answers when the link
  // has none. Both live in this browser only.
  useEffect(() => {
    const draft = readQuoteDraft(data.slug)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring from browser storage after hydration
    if (draft) setText(draft)
    if (fromUrl) return
    const saved = knownAnswers(readSavedAnswers(data.slug), data.questions)
    if (!Object.keys(saved).length) return
    setAnswers(saved)
    replaceAnswersInUrl(saved)
    // Only on arrival; later changes are saved as they happen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function replaceAnswersInUrl(next: Answers) {
    const url = new URL(window.location.href)
    const pairs = answersParam(next)
    if (pairs) url.searchParams.set('answers', pairs)
    else url.searchParams.delete('answers')
    window.history.replaceState(null, '', url)
  }

  function chooseAnswer(questionId: string, answerId: string) {
    const next = knownAnswers({ ...answers, [questionId]: answerId }, data.questions)
    setAnswers(next)
    setMissing((open) => open.filter((id) => id !== questionId))
    replaceAnswersInUrl(next)
    saveAnswers(data.slug, next)
  }

  function describe(value: string) {
    setText(value)
    saveQuoteDraft(data.slug, value)
  }

  // Point at what is missing (answers first, then the text) instead of sending.
  function check(event: FormEvent<HTMLFormElement>) {
    const open = data.questions
      .filter((question) => !Object.hasOwn(answers, question.id))
      .map((question) => question.id)
    setTried(true)
    setMissing(open)
    if (!open.length && !tooShort && !tooLong) {
      quoteSubmitting()
      return
    }
    event.preventDefault()
    if (open.length)
      document
        .querySelector<HTMLInputElement>(`[data-question-id="${open[0]}"] input[type="radio"]`)
        ?.focus()
    else document.getElementById('quote-description')?.focus()
  }

  // Numbered steps; "Your project" only when the service has questions.
  let steps = 0
  const projectStep = data.questions.length ? ++steps : 0
  const describeStep = ++steps
  const sendStep = ++steps
  const returnPath = quoteSelectionPath(data.slug, answers)

  return (
    <div
      // Marks the form as interactive once React has attached (tests wait for it, since input
      // before hydration would be lost).
      ref={(element) => element?.setAttribute('data-quote-ready', '')}
      className="py-8 pb-16"
    >
      {/* The quote form lives under its service: Services / <service> / Request a quote. */}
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
            {t('title')}
          </li>
        </ol>
      </nav>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
        {t('heading', { service: data.title })}
      </h1>
      {data.canOrder && <OrderSwitch slug={data.slug} current="quote" />}
      <p className="mt-3 max-w-2xl text-lg text-muted">{t('intro')}</p>

      <div className="max-w-3xl">
        <OrderQuestions
          questions={data.questions}
          answers={answers}
          onChange={chooseAnswer}
          euros={() => ''}
          step={projectStep}
          missing={missing}
          showPrices={false}
        />

        <form action={formAction} onSubmit={check}>
          <input type="hidden" name="answers" value={answersParam(answers)} />
          <section aria-labelledby="describe-title" className="mt-10">
            <h2 id="describe-title" data-step="" className={stepTitleClass}>
              <StepNumber step={describeStep} />
              {t('describeTitle')}
            </h2>
            <label htmlFor="quote-description" className="mt-4 block font-semibold">
              {t('describeLabel')}
            </label>
            <p id="quote-description-hint" className="mt-0.5 text-sm text-muted">
              {t('describeHint', { min: DESCRIPTION_MIN, max: DESCRIPTION_MAX })}
            </p>
            <textarea
              id="quote-description"
              name="description"
              value={text}
              onChange={(event) => describe(event.target.value)}
              rows={8}
              aria-describedby="quote-description-hint quote-description-status quote-description-count"
              aria-invalid={tooLong || (tried && tooShort) || undefined}
              className="mt-3 block w-full resize-y rounded-2xl border border-border bg-surface px-4 py-3 text-base leading-relaxed text-foreground transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary aria-invalid:border-[var(--error-text)] motion-reduce:transition-none"
            />
            <div className="mt-2 flex flex-wrap items-start justify-between gap-x-4 gap-y-1 text-sm">
              {/* Announced when the length state changes, not on every keystroke. */}
              <p
                id="quote-description-status"
                aria-live="polite"
                className="text-[var(--error-text)]"
              >
                {lengthStatus}
              </p>
              <p
                id="quote-description-count"
                className={`ml-auto tabular-nums ${tooLong ? 'text-[var(--error-text)]' : 'text-muted'}`}
              >
                {t('count', { count: length, max: DESCRIPTION_MAX })}
              </p>
            </div>
          </section>

          <section
            aria-labelledby="send-title"
            className="mt-10 rounded-3xl border border-border bg-surface p-5 sm:p-6"
          >
            <h2 id="send-title" data-step="" className={stepTitleClass}>
              <StepNumber step={sendStep} />
              {t('sendTitle')}
            </h2>
            <p className="mt-2 text-sm text-muted">{t('note')}</p>
            {signedIn === false ? (
              <div className="mt-5 rounded-2xl bg-accent p-4" data-sign-in-step="">
                <p className="font-semibold">{t('signInTitle')}</p>
                <p className="mt-1 text-sm text-muted">{t('signInBody')}</p>
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  <Link
                    href={{ pathname: '/login', query: { next: returnPath } }}
                    className={`${buttonClass('primary')} py-3`}
                  >
                    {shop('signIn')}
                  </Link>
                  <Link
                    href={{ pathname: '/signup', query: { next: returnPath } }}
                    className={`${buttonClass('secondary')} py-3`}
                  >
                    {shop('createAccount')}
                  </Link>
                </div>
              </div>
            ) : (
              <>
                {missing.length > 0 && (
                  <p role="alert" className="mt-4 text-sm text-[var(--error-text)]">
                    {shop('answerQuestionsFirst')}
                  </p>
                )}
                {state.error && (
                  <p role="alert" className="mt-4 text-sm text-[var(--error-text)]">
                    {t(`errors.${state.error}`, { min: DESCRIPTION_MIN, max: DESCRIPTION_MAX })}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={pending}
                  className={`mt-5 w-full sm:w-auto sm:min-w-56 ${buttonClass('primary')} py-3 disabled:opacity-60`}
                >
                  {pending ? t('sending') : t('send')}
                </button>
              </>
            )}
          </section>
        </form>
      </div>
    </div>
  )
}
