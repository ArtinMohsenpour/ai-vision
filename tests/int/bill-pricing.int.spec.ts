// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { BillLineError, billCharge, billTotals, billVatRate, lineTotal } from '@/lib/shop/bill-pricing'
import { billLabels } from '@/lib/shop/labels'
import { documentNumber } from '@/lib/shop/numbering'
import { paymentState } from '@/lib/shop/payment-state'

/** Intl uses no-break spaces; compare the visible text. */
const visible = (text: string) => text.replace(/[  ]/g, ' ')

const hourly = (hours: number | null, hourlyRate: number | null, title = 'Wartung') =>
  ({ title, pricing: 'hourly', hours, hourlyRate }) as const

describe('lineTotal', () => {
  it('multiplies hours by the rate and rounds to cents', () => {
    expect(lineTotal(hourly(3.5, 8000))).toBe(28000)
    expect(lineTotal(hourly(1.25, 3333))).toBe(4166)
  })

  it('accepts decimals that are not exact in floating point', () => {
    expect(lineTotal(hourly(1.1, 10000))).toBe(11000)
    expect(lineTotal(hourly(0.29, 10000))).toBe(2900)
  })

  it('uses the amount of a fixed line', () => {
    expect(lineTotal({ title: 'Setup', pricing: 'fixed', amount: 200000 })).toBe(200000)
  })

  it('rejects invalid lines', () => {
    expect(() => lineTotal(hourly(0, 8000))).toThrow(BillLineError)
    expect(() => lineTotal(hourly(1000.5, 8000))).toThrow(BillLineError)
    expect(() => lineTotal(hourly(1.234, 8000))).toThrow(BillLineError)
    expect(() => lineTotal(hourly(2, null))).toThrow(BillLineError)
    expect(() => lineTotal(hourly(null, 8000))).toThrow(BillLineError)
    expect(() => lineTotal(hourly(2, 80.5))).toThrow(BillLineError)
    expect(() => lineTotal({ title: 'Setup', pricing: 'fixed' })).toThrow(BillLineError)
    expect(() => lineTotal({ title: 'Setup', pricing: 'fixed', amount: 0 })).toThrow(BillLineError)
  })
})

describe('billTotals', () => {
  const lines = [hourly(3.5, 8000), { title: 'Fix', pricing: 'fixed', amount: 1001 } as const]

  it('adds VAT per line', () => {
    expect(billTotals(lines, 19)).toEqual({
      lineTotals: [28000, 1001],
      subtotal: 29001,
      discount: null,
      vat: 5510,
      total: 34511,
    })
  })

  it('has no VAT at rate 0', () => {
    const result = billTotals(lines, 0)
    expect(result.vat).toBe(0)
    expect(result.total).toBe(result.subtotal)
  })
})

describe('billVatRate', () => {
  it('follows the VAT mode', () => {
    expect(billVatRate('reverse_charge', 19)).toBe(0)
    expect(billVatRate('shop', 19)).toBe(19)
  })
})

describe('billCharge', () => {
  const bill = {
    number: 'Z-2026-0007',
    lines: [
      { ...hourly(3.5, 8000), lineTotal: 28000 },
      { title: 'Fix', pricing: 'fixed' as const, amount: 1001, lineTotal: 1001 },
    ],
    vatRate: 19 as const,
    vat: 5510,
    total: 34511,
    amountPaid: 0,
    balanceDue: 34511,
  }

  it('lists every line and VAT when nothing is paid (de)', () => {
    const charge = billCharge(bill, billLabels('de', 19))
    expect(charge.reduce((sum, line) => sum + line.amount, 0)).toBe(34511)
    expect(visible(charge[0].name)).toBe('Wartung · 3,5 h × 80,00 €')
    expect(charge[1].name).toBe('Fix')
    expect(charge.at(-1)).toEqual({ name: 'USt. 19 %', amount: 5510 })
  })

  it('names hourly lines in English', () => {
    const charge = billCharge(
      { ...bill, lines: [{ ...hourly(3.5, 8000, 'Maintenance'), lineTotal: 28000 }] },
      billLabels('en', 19),
    )
    expect(visible(charge[0].name)).toBe('Maintenance · 3.5 h × €80.00')
  })

  it('skips the VAT line without VAT', () => {
    const charge = billCharge({ ...bill, vat: 0, vatRate: 0 }, billLabels('en', 0))
    expect(charge).toHaveLength(2)
  })

  it('charges only the remaining amount when partly paid', () => {
    expect(
      billCharge({ ...bill, amountPaid: 10000, balanceDue: 24511 }, billLabels('en', 19)),
    ).toEqual([{ name: 'Remaining amount · Z-2026-0007', amount: 24511 }])
  })
})

describe('billLabels', () => {
  it('formats hours with the locale decimal separator and no trailing zeros', () => {
    const de = billLabels('de', 19)
    const en = billLabels('en', 19)
    expect(de.formatHours(3.5)).toBe('3,5 h')
    expect(en.formatHours(3.5)).toBe('3.5 h')
    expect(de.formatHours(2)).toBe('2 h')
    expect(de.formatHours(0.25)).toBe('0,25 h')
    expect(visible(de.formatRate(8000))).toBe('80,00 €')
    expect(visible(en.formatRate(8000))).toBe('€80.00')
    expect(de.remainingLabel).toBe('Restbetrag')
  })
})

describe('documentNumber', () => {
  it('pads the id and uses the year', () => {
    expect(documentNumber('Z', '2026-11-28T10:00:00.000Z', 7)).toBe('Z-2026-0007')
    expect(documentNumber('R', '2026-06-01T10:00:00.000Z', 42)).toBe('R-2026-0042')
  })
})

describe('paymentState', () => {
  it('accepts entries without a kind', () => {
    expect(paymentState(1000, [{ status: 'paid', amount: 400, refunded: 0 }], [])).toMatchObject({
      amountPaid: 400,
      balanceDue: 600,
      paymentStatus: 'deposit_paid',
    })
  })
})
