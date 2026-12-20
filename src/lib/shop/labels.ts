import type { ChargeNames } from './pricing'
import type { VatRate } from './types'

/** Line item names on the Stripe payment page and receipt, in the customer's language. */
export function chargeLabels(
  locale: 'de' | 'en',
  vatRate: VatRate,
): Omit<ChargeNames, 'orderNumber' | 'serviceTitle'> {
  return locale === 'de'
    ? {
        vatLabel: `USt. ${vatRate} %`,
        depositLabel: 'Anzahlung',
        balanceLabel: 'Restbetrag',
        discountLabel: 'Rabattcode',
      }
    : {
        vatLabel: `VAT ${vatRate}%`,
        depositLabel: 'Deposit',
        balanceLabel: 'Remaining balance',
        discountLabel: 'Discount code',
      }
}

export type BillLabels = {
  vatLabel: string
  remainingLabel: string
  discountLabel: string
  formatHours: (hours: number) => string
  formatRate: (cents: number) => string
}

/** Wording and number formats for a payment request on the Stripe page, in the customer's language. */
export function billLabels(locale: 'de' | 'en', vatRate: VatRate): BillLabels {
  const intl = locale === 'de' ? 'de-DE' : 'en-IE'
  const hours = new Intl.NumberFormat(intl, { maximumFractionDigits: 2 })
  const rate = new Intl.NumberFormat(intl, {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return {
    vatLabel: chargeLabels(locale, vatRate).vatLabel,
    remainingLabel: locale === 'de' ? 'Restbetrag' : 'Remaining amount',
    discountLabel: chargeLabels(locale, vatRate).discountLabel,
    formatHours: (value) => `${hours.format(value)} h`,
    formatRate: (cents) => rate.format(cents / 100),
  }
}
