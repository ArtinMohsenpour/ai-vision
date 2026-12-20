import type { NumberFieldServerComponent } from 'payload'

import { readShopSettings } from '@/lib/shop/config'
import { BillSummaryView } from './bill-summary-view'

const BillSummary: NumberFieldServerComponent = async ({ payload, data }) => {
  const frozen = Boolean(data.sentAt)
  const shopRate = frozen ? 0 : (await readShopSettings(payload)).vatRate
  const discount = data.discount?.amount
    ? {
        code: String(data.discount.code ?? ''),
        percent: Number(data.discount.percent ?? 0),
        amount: Number(data.discount.amount),
      }
    : null
  return (
    <BillSummaryView
      shopRate={shopRate}
      saved={
        frozen
          ? {
              subtotal: data.subtotal,
              discount,
              vatRate: data.vatRate,
              vat: data.vat,
              total: data.total,
            }
          : null
      }
    />
  )
}

export default BillSummary
