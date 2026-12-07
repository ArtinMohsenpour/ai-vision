'use client'

import { useConfig, useFormFields } from '@payloadcms/ui'
import { getDataByPath } from 'payload/shared'
import { useEffect, useState } from 'react'

import { BillLineError, billTotals, billVatRate } from '@/lib/shop/bill-pricing'
import { isDiscountPercent, type DiscountTerms } from '@/lib/shop/discount'
import { formatEuros } from '@/lib/shop/money'
import type { VatRate } from '@/lib/shop/types'
import type { Bill, DiscountCode } from '@/payload-types'

type Discount = { code: string; percent: number; amount: number }
export type Summary = {
  subtotal: number
  discount: Discount | null
  vatRate: number
  vat: number
  total: number
}

const relationId = (value: unknown): number | null =>
  typeof value === 'number'
    ? value
    : value && typeof value === 'object' && 'id' in value && typeof value.id === 'number'
      ? value.id
      : null

/** The chosen code's terms, loaded from the admin API while the bill is a draft (preview only). */
function useDiscountTerms(codeId: number | null): DiscountTerms | null {
  const { config } = useConfig()
  const [loaded, setLoaded] = useState<{ id: number; terms: DiscountTerms | null } | null>(null)
  useEffect(() => {
    if (codeId === null) return
    let live = true
    fetch(`${config.routes.api}/discount-codes/${codeId}?depth=0`, { credentials: 'include' })
      .then((response) => (response.ok ? (response.json() as Promise<DiscountCode>) : null))
      .then((code) => {
        if (!live) return
        setLoaded({
          id: codeId,
          terms:
            code && isDiscountPercent(code.percent)
              ? { code: code.code, percent: code.percent, maxAmount: code.maxDiscount ?? null }
              : null,
        })
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [codeId, config.routes.api])
  return codeId !== null && loaded?.id === codeId ? loaded.terms : null
}

export function BillSummaryView({ shopRate, saved }: { shopRate: VatRate; saved: Summary | null }) {
  const fields = useFormFields(([fields]) => fields)
  const codeId = saved ? null : relationId(getDataByPath(fields, 'discountCode'))
  const terms = useDiscountTerms(codeId)
  let summary = saved
  if (!summary) {
    const lines = getDataByPath<Bill['lines']>(fields, 'lines') ?? []
    const mode = getDataByPath<Bill['vatMode']>(fields, 'vatMode') ?? 'shop'
    const vatRate = billVatRate(mode, shopRate)
    try {
      summary = { ...billTotals(lines, vatRate, terms), vatRate }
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
          {summary.discount && summary.discount.amount > 0 && (
            <div>
              <dt>
                Discount {summary.discount.code} (−{summary.discount.percent} %)
              </dt>
              <dd>−{formatEuros(summary.discount.amount, 'de')}</dd>
            </div>
          )}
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
      {codeId !== null && !terms && !saved && <p>Loading the discount code …</p>}
    </section>
  )
}
