'use client'

import { useRouter } from 'next/navigation'
import { useActionState, useEffect, type ReactNode } from 'react'

import { buttonClass } from '@/components/site/cms-link'
import type { MaintenanceResult } from '@/lib/shop/maintenance-actions'

export function MaintenanceActionForm({
  action,
  children,
  label,
  working,
  primary,
  errors,
}: {
  action: (state: MaintenanceResult, form: FormData) => Promise<MaintenanceResult>
  children: ReactNode
  label: string
  working: string
  primary: boolean
  errors: Record<NonNullable<MaintenanceResult['error']>, string>
}) {
  const [state, formAction, pending] = useActionState(action, {})
  return (
    <form action={formAction} className="space-y-3">
      {children}
      {state.error && (
        <p role="alert" className="text-sm text-[var(--error-text)]">
          {errors[state.error]}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className={`${buttonClass(primary ? 'primary' : 'secondary')} disabled:opacity-60`}
      >
        {pending ? working : label}
      </button>
    </form>
  )
}

export function MaintenanceStatusRefresh({ children }: { children: ReactNode }) {
  const router = useRouter()
  useEffect(() => {
    let count = 0
    const handle = window.setInterval(() => {
      router.refresh()
      if (++count >= 8) window.clearInterval(handle)
    }, 3500)
    return () => window.clearInterval(handle)
  }, [router])
  return (
    <p role="status" className="text-sm text-muted">
      {children}
    </p>
  )
}
