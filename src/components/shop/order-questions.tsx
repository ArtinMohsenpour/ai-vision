'use client'

import { useTranslations } from 'next-intl'

import type { OrderPageQuestion } from '@/lib/shop/order-page'
import type { Answers, RecurringPrice } from '@/lib/shop/types'
import { StepNumber, stepTitleClass } from './step-heading'

type Props = {
  questions: OrderPageQuestion[]
  answers: Answers
  onChange: (questionId: string, answerId: string) => void
  euros: (cents: number) => string
  step: number
  /** Questions the customer tried to skip; they are marked until answered. */
  missing: string[]
  /** False on the quote form: no prices, "no extra cost" labels or extra days (Rheino prices the quote). */
  showPrices?: boolean
}

/**
 * Step 1 of the order page and the quote form ("Your project"): the service's questions as radio
 * cards. Nothing is preselected. Prices are shown for information; checkout prices the answers again.
 */
export function OrderQuestions({
  questions,
  answers,
  onChange,
  euros,
  step,
  missing,
  showPrices = true,
}: Props) {
  const t = useTranslations('Shop')
  if (!questions.length) return null
  const recurring = (price: RecurringPrice) =>
    t(price.interval === 'year' ? 'perYear' : 'perMonth', { price: euros(price.amount) })

  return (
    <section aria-labelledby="project-title" className="mt-10">
      <h2 id="project-title" data-step="" className={stepTitleClass}>
        <StepNumber step={step} />
        {t('stepProject')}
      </h2>
      <p className="mt-1 text-sm text-muted">{t('stepProjectIntro')}</p>
      <div className="mt-5 space-y-6">
        {questions.map((question) => {
          const open = missing.includes(question.id)
          const helpId = `question-help-${question.id}`
          return (
            <fieldset
              key={question.id}
              data-question-id={question.id}
              aria-describedby={question.help ? helpId : undefined}
              aria-invalid={open || undefined}
              className={`rounded-2xl ${open ? 'outline-2 outline-offset-4 outline-[var(--error-text)]' : ''}`}
            >
              <legend className="font-semibold">{question.question}</legend>
              {question.help && (
                <p id={helpId} className="mt-0.5 text-sm text-muted">
                  {question.help}
                </p>
              )}
              {open && (
                <p className="mt-1 text-sm text-[var(--error-text)]">{t('questionMissing')}</p>
              )}
              <div className="mt-3 space-y-2.5">
                {question.answers.map((answer) => {
                  const checked = answers[question.id] === answer.id
                  const price = [
                    ...(answer.price > 0 ? [t('extraPrice', { price: euros(answer.price) })] : []),
                    ...(answer.recurring ? [recurring(answer.recurring)] : []),
                  ].join(' · ')
                  return (
                    <label
                      key={answer.id}
                      className={`flex cursor-pointer items-start gap-3.5 rounded-2xl border p-3.5 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary motion-reduce:transition-none ${
                        checked
                          ? 'border-primary bg-accent ring-1 ring-primary'
                          : 'border-border bg-surface hover:border-foreground/30'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`question-${question.id}`}
                        value={answer.id}
                        checked={checked}
                        onChange={() => onChange(question.id, answer.id)}
                        className="mt-1 size-4 shrink-0 accent-primary"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                          <span className="font-medium">{answer.label}</span>
                          {showPrices && (
                            <span
                              className={`text-sm tabular-nums ${price ? 'font-semibold' : 'text-muted'}`}
                            >
                              {price || t('answerFree')}
                            </span>
                          )}
                        </span>
                        {answer.description && (
                          <span className="mt-0.5 block text-sm leading-relaxed text-muted">
                            {answer.description}
                          </span>
                        )}
                        {showPrices && answer.days > 0 && (
                          <span className="mt-1 block text-xs text-muted">
                            {t('extraDays', { days: answer.days })}
                          </span>
                        )}
                      </span>
                    </label>
                  )
                })}
              </div>
            </fieldset>
          )
        })}
      </div>
    </section>
  )
}
