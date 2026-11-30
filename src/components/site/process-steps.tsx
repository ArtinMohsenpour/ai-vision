import { getTranslations } from 'next-intl/server'

import { isSiteIcon, type SiteIconName } from '@/fields/icons'
import type { WebsiteLocale } from '@/lib/pages'
import type { ContentItem } from '@/payload-types'
import { Emphasis } from './emphasis'
import { SiteIcon } from './site-icon'

type Steps = NonNullable<NonNullable<ContentItem>[number]['steps']>

const parts = [
  { field: 'yourPart', label: 'stepYourPart', icon: 'people' },
  { field: 'ourPart', label: 'stepOurPart', icon: 'tools' },
  { field: 'result', label: 'stepResult', icon: 'check' },
] as const satisfies readonly { field: keyof Steps[number]; label: string; icon: SiteIconName }[]

// Static class names, so Tailwind generates them: the parts sit side by side on large screens.
const partColumns: Record<number, string> = { 2: 'lg:grid-cols-2', 3: 'lg:grid-cols-3' }

/**
 * The "detailed steps" layout of a Timeline item: one card per step with what the customer does,
 * what we do and what they get, joined by a line. Wide screens get an overview of all steps on top
 * that links to each card (`anchorPrefix-step-N`).
 */
export async function ProcessSteps({
  steps,
  locale,
  anchorPrefix,
}: {
  steps: Steps
  locale: WebsiteLocale
  anchorPrefix: string
}) {
  const t = await getTranslations({ locale, namespace: 'Content' })
  const anchor = (index: number) => `${anchorPrefix}-step-${index + 1}`
  return (
    <div data-process-steps="">
      {steps.length > 2 && (
        <nav aria-label={t('stepsOverview')} className="mb-10 hidden lg:block">
          <ol className="relative grid" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
            <span
              aria-hidden="true"
              className="absolute top-5 h-px bg-linear-to-r from-primary/60 via-border to-border"
              style={{ insetInline: `calc(100% / ${steps.length * 2})` }}
            />
            {steps.map((step, index) => (
              <li key={step.id ?? index} className="relative px-1.5">
                <a
                  href={`#${anchor(index)}`}
                  className="group flex flex-col items-center gap-2.5 rounded-xl pb-1 text-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
                >
                  <span className="flex size-10 items-center justify-center rounded-full border border-primary/30 bg-chip text-sm font-semibold text-primary tabular-nums shadow-card transition-colors group-hover:border-primary/70">
                    {index + 1}
                  </span>
                  <span className="text-sm leading-snug font-medium text-balance text-muted transition-colors group-hover:text-foreground">
                    {step.title}
                  </span>
                </a>
              </li>
            ))}
          </ol>
        </nav>
      )}
      <ol className="space-y-4 sm:space-y-5">
        {steps.map((step, index) => {
          const details = parts.filter(({ field }) => step[field]?.trim())
          return (
            <li key={step.id ?? index} id={anchor(index)} className="relative">
              {index < steps.length - 1 && (
                <span
                  aria-hidden="true"
                  className="absolute top-full left-11 h-4 w-px bg-linear-to-b from-primary/60 to-border sm:left-13 sm:h-5"
                />
              )}
              <article className="rounded-2xl border border-border bg-surface p-5 shadow-card sm:p-7">
                <div className="flex items-start gap-4 sm:gap-5">
                  <span
                    aria-hidden="true"
                    className="relative flex size-12 shrink-0 items-center justify-center rounded-full border border-primary/30 bg-chip text-base font-semibold text-primary tabular-nums shadow-card"
                  >
                    {isSiteIcon(step.icon) ? (
                      <>
                        <SiteIcon name={step.icon} size={22} />
                        <span className="absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full bg-primary text-[0.625rem] font-bold text-primary-foreground">
                          {index + 1}
                        </span>
                      </>
                    ) : (
                      index + 1
                    )}
                  </span>
                  <div className="min-w-0 flex-1 pt-0.5">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
                        {t('stepOf', { step: index + 1, total: steps.length })}
                      </p>
                      {step.note && (
                        <span className="rounded-full border border-border px-2.5 py-0.5 text-xs text-muted">
                          {step.note}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1.5 text-lg font-semibold tracking-tight text-balance sm:text-xl">
                      {step.title}
                    </h3>
                  </div>
                </div>
                {/* Full card width on phones; lined up with the title from 640 px. */}
                {step.text && (
                  <p className="mt-3 max-w-3xl leading-relaxed text-pretty text-muted sm:mt-2 sm:ml-17">
                    <Emphasis text={step.text} />
                  </p>
                )}
                {details.length > 0 && (
                  <dl
                    className={`mt-5 grid gap-3 sm:mt-6 sm:ml-17 ${partColumns[details.length] ?? ''}`}
                  >
                    {details.map(({ field, label, icon }) => {
                      const result = field === 'result'
                      return (
                        <div
                          key={field}
                          data-step-part={field}
                          className={`rounded-xl border p-4 ${result ? 'border-primary/35 bg-chip/45' : 'border-border bg-tint/70'}`}
                        >
                          <dt
                            className={`flex items-center gap-2 text-xs font-semibold tracking-[0.12em] uppercase ${result ? 'text-primary' : 'text-muted'}`}
                          >
                            <SiteIcon name={icon} size={16} />
                            {t(label)}
                          </dt>
                          <dd className={`mt-2 text-sm leading-relaxed text-pretty ${result ? 'text-foreground' : 'text-muted'}`}>
                            <Emphasis text={step[field] ?? ''} />
                          </dd>
                        </div>
                      )
                    })}
                  </dl>
                )}
              </article>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
