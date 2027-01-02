'use client'

import { useTranslations } from 'next-intl'
import { useActionState } from 'react'

import { buttonClass } from '@/components/site/cms-link'
import type { ProductOrderState } from '@/lib/shop/product-order-state'

/** Another package for a running product subscription. Prices are checked on the server. */
export function PackageForm({
  action,
  packages,
  current,
}: {
  action: (state: ProductOrderState, form: FormData) => Promise<ProductOrderState>
  packages: { id: string; name: string; price: number; label: string }[]
  current: string
}) {
  const t = useTranslations('ProductAccount')
  const errors = useTranslations('ProductOrder')
  const [state, formAction, pending] = useActionState(action, {})
  return (
    <form action={formAction} className="space-y-3">
      <fieldset className="grid gap-2">
        <legend className="sr-only">{t('change')}</legend>
        {packages.map((entry) => (
          <label
            key={entry.id}
            className="flex cursor-pointer items-center gap-3 rounded-xl border border-border px-3 py-2.5 has-checked:border-primary has-checked:bg-accent"
          >
            <input
              type="radio"
              name="package"
              value={entry.id}
              defaultChecked={entry.id === current}
              required
              className="size-4 shrink-0 accent-primary"
            />
            <input type="hidden" name={`price-${entry.id}`} value={entry.price} />
            <span className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-4">
              <span className="font-medium">{entry.name}</span>
              <span className="text-muted">
                {entry.label}
                {entry.id === current && ` · ${t('current')}`}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      {state.error && (
        <p role="alert" className="text-[var(--error-text)]">
          {errors(`errors.${state.error}`)}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className={`${buttonClass('primary')} disabled:opacity-60`}
      >
        {t(pending ? 'working' : 'changeConfirm')}
      </button>
    </form>
  )
}
