import type { NumberFieldServerComponent } from 'payload'

import { readShopSettings } from '@/lib/shop/config'
import { BillSummaryView } from './bill-summary-view'

const BillSummary: NumberFieldServerComponent = async ({ payload, data }) => {
  const frozen = Boolean(data.sentAt)
  const shopRate = frozen ? 0 : (await readShopSettings(payload)).vatRate
  return (
    <BillSummaryView
      shopRate={shopRate}
      saved={
        frozen
          ? { subtotal: data.subtotal, vatRate: data.vatRate, vat: data.vat, total: data.total }
          : null
      }
    />
  )
}

export default BillSummary
