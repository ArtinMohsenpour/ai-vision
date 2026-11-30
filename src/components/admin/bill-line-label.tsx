'use client'

import { useRowLabel } from '@payloadcms/ui'

import { BillLineError, lineTotal } from '@/lib/shop/bill-pricing'
import type { Bill } from '@/payload-types'
import { formatEuros } from '@/lib/shop/money'

export default function BillLineLabel() {
  const { data, rowNumber } = useRowLabel<Bill['lines'][number]>()
  const title = data?.title?.trim()
  let total: string | null = null
  if (data?.pricing) {
    try {
      total = formatEuros(lineTotal(data), 'de')
    } catch (error) {
      if (!(error instanceof BillLineError)) throw error
    }
  }
  return (
    <span>
      {title || `Line ${String((rowNumber ?? 0) + 1).padStart(2, '0')}`}
      {total && ` · ${total}`}
    </span>
  )
}
