'use client'

import { useFormFields } from '@payloadcms/ui'
import { getDataByPath } from 'payload/shared'

import { BillLineError, billTotals, billVatRate } from '@/lib/shop/bill-pricing'
import { formatEuros } from '@/lib/shop/money'
import type { VatRate } from '@/lib/shop/types'
import type { Bill } from '@/payload-types'

type Summary = { subtotal: number; vatRate: number; vat: number; total: number }

export function BillSummaryView({ shopRate, saved }: { shopRate: VatRate; saved: Summary | null }) {
  const fields = useFormFields(([fields]) => fields)
  let summary = saved
  if (!summary) {
    const lines = getDataByPath<Bill['lines']>(fields, 'lines') ?? []
    const mode = getDataByPath<Bill['vatMode']>(fields, 'vatMode') ?? 'shop'
    const vatRate = billVatRate(mode, shopRate)
    try {
      summary = { ...billTotals(lines, vatRate), vatRate }
    } catch (error) {
      if (!(error instanceof BillLineError)) throw error
    }
  }
  return (
    <section className="bill-summary" aria-label="Bill totals">
      <h3>Bill totals</h3>
      {summary ? (
        <dl>
          <div>
            <dt>Subtotal (net)</dt>
            <dd>{formatEuros(summary.subtotal, 'de')}</dd>
          </div>
          <div>
            <dt>VAT ({summary.vatRate} %)</dt>
            <dd>{formatEuros(summary.vat, 'de')}</dd>
          </div>
          <div>
            <dt>Total</dt>
            <dd>{formatEuros(summary.total, 'de')}</dd>
          </div>
        </dl>
      ) : (
        <p>Complete the hours and rate or fixed amount on each line to see the total.</p>
      )}
    </section>
  )
}
