'use client'

import { useTranslations } from 'next-intl'

import type { OrderPageExtra } from '@/lib/shop/order-page'
import type { MaintenanceConfig, MaintenancePlan } from '@/lib/shop/types'
import { StepNumber, stepTitleClass } from './step-heading'

type Option = {
  plan: MaintenancePlan
  title: string
  price: string
  text: string
  badge?: string
  detail?: string
}

/**
 * "Maintenance after launch" on the order page: no maintenance, Maintenance (the service's
 * starting price plus the add-ons of chosen extras) or Maintenance Plus (one price for every
 * extra). Native radio buttons, so arrow keys and screen readers work as expected. The price is
 * shown for information; the server recalculates it and nothing is charged now.
 */
export function MaintenanceChoice({
  maintenance,
  basicMonthly,
  addOns,
  plan,
  onChange,
  euros,
  step,
}: {
  maintenance: MaintenanceConfig
  /** Basic plan for the current selection: starting price plus add-ons. */
  basicMonthly: number | null
  /** Chosen extras that raise the basic plan. */
  addOns: Pick<OrderPageExtra, 'id' | 'title' | 'maintenanceSurcharge'>[]
  plan: MaintenancePlan
  onChange: (plan: MaintenancePlan) => void
  euros: (cents: number) => string
  /** The step number on the order page. */
  step: number
}) {
  const t = useTranslations('Shop')
  if (maintenance.basic === null && maintenance.plus === null) return null
  const perMonth = (cents: number) => t('perMonth', { price: euros(cents) })
  const options: Option[] = [
    { plan: 'none', title: t('maintenanceNone'), price: euros(0), text: t('maintenanceNoneText') },
  ]
  if (maintenance.basic !== null && basicMonthly !== null)
    options.push({
      plan: 'basic',
      title: t('maintenanceBasic'),
      price: perMonth(basicMonthly),
      text: t('maintenanceBasicText'),
      detail: addOns.length
        ? [
            t('maintenanceStart', { price: euros(maintenance.basic) }),
            ...addOns.map((extra) =>
              t('maintenanceAddOn', {
                price: euros(extra.maintenanceSurcharge),
                title: extra.title,
              }),
            ),
          ].join(' · ')
        : undefined,
    })
  if (maintenance.plus !== null)
    options.push({
      plan: 'plus',
      title: t('maintenancePlus'),
      price: perMonth(maintenance.plus),
      badge: t('maintenancePlusBadge'),
      text:
        maintenance.plusHours !== null && maintenance.plusHours > 0
          ? t('maintenancePlusText', { hours: maintenance.plusHours })
          : t('maintenancePlusTextNoHours'),
    })

  return (
    <fieldset data-maintenance="" className="mt-10" aria-describedby="maintenance-intro">
      <legend data-step="" className={stepTitleClass}>
        <StepNumber step={step} />
        {t('maintenanceTitle')}
      </legend>
      <p id="maintenance-intro" className="mt-1 text-sm text-muted">
        {t('maintenanceIntro')}
      </p>
      <div className="mt-3 space-y-3">
        {options.map((option) => {
          const checked = plan === option.plan
          return (
            <label
              key={option.plan}
              className={`flex cursor-pointer items-start gap-4 rounded-2xl border p-4 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary motion-reduce:transition-none ${
                checked
                  ? 'border-primary bg-accent ring-1 ring-primary'
                  : 'border-border bg-surface hover:border-foreground/30'
              }`}
            >
              <input
                type="radio"
                name="maintenance-choice"
                value={option.plan}
                checked={checked}
                onChange={() => onChange(option.plan)}
                className="mt-1 size-4 shrink-0 accent-primary"
              />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <span className="flex flex-wrap items-center gap-2 font-semibold">
                    {option.title}
                    {option.badge && (
                      <span className="rounded-full border border-primary/30 bg-chip px-2 py-0.5 text-[0.6875rem] font-medium text-primary">
                        {option.badge}
                      </span>
                    )}
                  </span>
                  <span className="text-sm font-semibold tabular-nums">{option.price}</span>
                </span>
                <span className="mt-1 block text-sm leading-relaxed text-muted">{option.text}</span>
                {option.detail && (
                  <span className="mt-2 block text-xs leading-relaxed text-muted">
                    {option.detail}
                  </span>
                )}
              </span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
