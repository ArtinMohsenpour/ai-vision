import { getTranslations } from 'next-intl/server'

import type { MaintenanceResult } from '@/lib/shop/maintenance-actions'
import { MaintenanceActionForm, MaintenanceStatusRefresh } from './maintenance-interactions'

export async function MaintenanceForm({
  action,
  operation,
  amount,
  ends,
  price,
  plan,
}: {
  action: (state: MaintenanceResult, form: FormData) => Promise<MaintenanceResult>
  operation: 'activate' | 'cancel' | 'portal' | 'subscribe' | 'withdraw'
  amount?: string
  ends?: string
  price?: number
  plan?: 'basic' | 'plus'
}) {
  const t = await getTranslations('MaintenanceBilling')
  const starting = operation === 'activate' || operation === 'subscribe'
  return (
    <MaintenanceActionForm
      action={action}
      label={t(operation)}
      working={t('working')}
      primary={starting}
      errors={{
        consent: t('errors.consent'),
        unavailable: t('errors.unavailable'),
        rateLimited: t('errors.rateLimited'),
        cancellationChanged: t('errors.cancellationChanged'),
        previousPlanActive: t('errors.previousPlanActive'),
      }}
    >
      {starting && (
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            name="consent"
            value="yes"
            required
            className="mt-1 accent-primary"
          />
          <span>{t('consent', { amount: amount ?? '' })}</span>
        </label>
      )}
      {plan && <input type="hidden" name="plan" value={plan} />}
      {price !== undefined && <input type="hidden" name="price" value={price} />}
      {ends && <input type="hidden" name="ends" value={ends} />}
    </MaintenanceActionForm>
  )
}

export async function MaintenanceReturning() {
  const t = await getTranslations('MaintenanceBilling')
  return <MaintenanceStatusRefresh>{t('returning')}</MaintenanceStatusRefresh>
}
