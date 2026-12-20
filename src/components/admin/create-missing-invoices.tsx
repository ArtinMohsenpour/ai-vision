'use client'

import { Button, useConfig } from '@payloadcms/ui'
import { useState } from 'react'

/** Shop settings → Invoice details: issue invoices that waited for missing details or a § 19 fix. */
export default function CreateMissingInvoices() {
  const { config } = useConfig()
  const [state, setState] = useState<'idle' | 'busy' | 'error' | number>('idle')
  async function run() {
    setState('busy')
    try {
      const response = await fetch(
        `${config.routes.api}/globals/shop-settings/create-missing-invoices`,
        { method: 'POST', credentials: 'include' },
      )
      if (!response.ok) throw new Error(String(response.status))
      setState(((await response.json()) as { issued: number }).issued)
    } catch {
      setState('error')
    }
  }
  return (
    <div className="field-type" style={{ marginTop: '0.5rem' }}>
      <Button buttonStyle="secondary" size="small" onClick={run} disabled={state === 'busy'}>
        {state === 'busy' ? 'Creating …' : 'Create missing invoices'}
      </Button>
      <p className="field-description">
        {typeof state === 'number'
          ? state
            ? `Created ${state} invoice${state === 1 ? '' : 's'}.`
            : 'No invoices were missing.'
          : state === 'error'
            ? 'Could not create invoices. Check the details above and try again.'
            : 'For payments since invoicing started that are still without an invoice. Saving these settings does the same.'}
      </p>
    </div>
  )
}
