import { describe, expect, it } from 'vitest'

import {
  billAwaitingStripe,
  billBelowStripeMinimum,
  billCancelledNote,
  billDisplayStatus,
  billPaidOn,
  billPayable,
  billPriceNote,
} from '@/lib/shop/bill-visibility'
import type { Bill } from '@/payload-types'

type Payment = NonNullable<Bill['payments']>[number]
type ManualPayment = NonNullable<Bill['manualPayments']>[number]

const payment = (status: Payment['status'], data: Partial<Payment> = {}): Payment => ({
  status,
  amount: 34748,
  refunded: 0,
  checkoutSessionId: `cs_test_${status}`,
  checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test',
  expiresAt: '2026-11-28T13:00:00Z',
  ...data,
})
const transfer = (amount: number, date: string): ManualPayment => ({
  amount,
  method: 'bank_transfer',
  date,
})

/** A sent, unpaid bill of 347,48 €; `data` sets what the lifecycle hook would have derived. */
const bill = (data: Partial<Bill> = {}) =>
  ({
    status: 'sent',
    paymentStatus: 'unpaid',
    total: 34748,
    amountPaid: 0,
    balanceDue: 34748,
    payments: [],
    manualPayments: [],
    ...data,
  }) as Bill

const paid = { paymentStatus: 'paid', amountPaid: 34748, balanceDue: 0 } as const

describe('bill status in the customer account', () => {
  it('is open while nothing is paid, also with a Stripe page still open', () => {
    expect(billDisplayStatus(bill())).toBe('open')
    expect(billDisplayStatus(bill({ payments: [payment('open')] }))).toBe('open')
    expect(billDisplayStatus(bill({ payments: [payment('expired'), payment('failed')] }))).toBe(
      'open',
    )
  })

  it('is processing while a bank payment through Stripe is pending', () => {
    expect(billDisplayStatus(bill({ payments: [payment('pending')] }))).toBe('processing')
  })

  it('is partly paid after a bank transfer for part of the total', () => {
    expect(
      billDisplayStatus(
        bill({
          paymentStatus: 'deposit_paid',
          amountPaid: 10000,
          balanceDue: 24748,
          manualPayments: [transfer(10000, '2026-11-20T00:00:00Z')],
        }),
      ),
    ).toBe('partly_paid')
  })

  it('is paid, refunded or partly refunded as the payments say', () => {
    expect(billDisplayStatus(bill({ ...paid, payments: [payment('paid')] }))).toBe('paid')
    expect(billDisplayStatus(bill({ ...paid, paymentStatus: 'refunded' }))).toBe('refunded')
    expect(billDisplayStatus(bill({ ...paid, paymentStatus: 'partially_refunded' }))).toBe(
      'partially_refunded',
    )
  })

  it('is cancelled once cancelled, unless money arrived anyway (the owner refunds it)', () => {
    expect(billDisplayStatus(bill({ status: 'cancelled' }))).toBe('cancelled')
    expect(billDisplayStatus(bill({ status: 'cancelled', payments: [payment('expired')] }))).toBe(
      'cancelled',
    )
    expect(
      billDisplayStatus(bill({ status: 'cancelled', ...paid, payments: [payment('paid')] })),
    ).toBe('paid')
    expect(
      billDisplayStatus(bill({ status: 'cancelled', ...paid, paymentStatus: 'refunded' })),
    ).toBe('refunded')
  })

  it('maps a draft safely, although customers never see one', () => {
    expect(billDisplayStatus(bill({ status: 'draft' }))).toBe('open')
  })
})

describe('paying a bill', () => {
  it('is possible while sent, something is due and no payment is pending', () => {
    expect(billPayable(bill())).toBe(true)
    // An open Stripe page is reused, so the button stays.
    expect(billPayable(bill({ payments: [payment('open')] }))).toBe(true)
    expect(
      billPayable(bill({ paymentStatus: 'deposit_paid', amountPaid: 10000, balanceDue: 24748 })),
    ).toBe(true)
  })

  it('is not possible for a draft, a cancelled, a paid or a pending bill', () => {
    expect(billPayable(bill({ status: 'draft' }))).toBe(false)
    expect(billPayable(bill({ status: 'cancelled' }))).toBe(false)
    expect(billPayable(bill({ ...paid, payments: [payment('paid')] }))).toBe(false)
    expect(billPayable(bill({ payments: [payment('pending')] }))).toBe(false)
    expect(billPayable(bill({ balanceDue: null }))).toBe(false)
  })

  it('needs at least Stripe’s minimum of 0,50 € due', () => {
    const partly = { paymentStatus: 'deposit_paid', amountPaid: 34700 } as const
    expect(billPayable(bill({ ...partly, balanceDue: 50 }))).toBe(true)
    expect(billPayable(bill({ ...partly, balanceDue: 49 }))).toBe(false)
    expect(billPayable(bill({ ...partly, balanceDue: 1 }))).toBe(false)
  })
})

describe('a balance too small to pay online', () => {
  const partly = { paymentStatus: 'deposit_paid', amountPaid: 34700 } as const

  it('is noted while a sent bill has 0,01 € to 0,49 € due and nothing is pending', () => {
    expect(billBelowStripeMinimum(bill({ ...partly, balanceDue: 49 }))).toBe(true)
    expect(billBelowStripeMinimum(bill({ ...partly, balanceDue: 1 }))).toBe(true)
  })

  it('is not noted when the bill can be paid, nothing is due, it is pending or not sent', () => {
    expect(billBelowStripeMinimum(bill())).toBe(false)
    expect(billBelowStripeMinimum(bill({ ...partly, balanceDue: 50 }))).toBe(false)
    expect(billBelowStripeMinimum(bill({ ...paid }))).toBe(false)
    expect(
      billBelowStripeMinimum(bill({ ...partly, balanceDue: 49, payments: [payment('pending')] })),
    ).toBe(false)
    expect(billBelowStripeMinimum(bill({ ...partly, balanceDue: 49, status: 'cancelled' }))).toBe(
      false,
    )
    expect(billBelowStripeMinimum(bill({ ...partly, balanceDue: 49, status: 'draft' }))).toBe(false)
  })
})

describe('the note on a cancelled bill', () => {
  it('says nothing is due, also after a refund', () => {
    expect(billCancelledNote(bill({ status: 'cancelled' }))).toBe('cancelled')
    expect(
      billCancelledNote(
        bill({ status: 'cancelled', ...paid, paymentStatus: 'refunded', amountRefunded: 34748 }),
      ),
    ).toBe('cancelled')
  })

  it('promises a refund while money received on it is not refunded', () => {
    expect(
      billCancelledNote(bill({ status: 'cancelled', ...paid, payments: [payment('paid')] })),
    ).toBe('cancelledRefund')
    expect(
      billCancelledNote(
        bill({
          status: 'cancelled',
          ...paid,
          paymentStatus: 'partially_refunded',
          amountRefunded: 10000,
        }),
      ),
    ).toBe('cancelledRefund')
  })

  it('is absent while the bill is not cancelled', () => {
    expect(billCancelledNote(bill())).toBeNull()
    expect(billCancelledNote(bill({ ...paid }))).toBeNull()
  })
})

describe('the price note on a bill', () => {
  const shop = (vatRate: 0 | 19) => ({ vatRate, priceNote: 'Shop note' })

  it('is the Shop settings note while the shop charges the bill’s frozen VAT', () => {
    expect(billPriceNote(bill({ vatMode: 'shop', vatRate: 19 }), shop(19))).toEqual({
      kind: 'shop',
      text: 'Shop note',
    })
    expect(billPriceNote(bill({ vatMode: 'shop', vatRate: 0 }), shop(0))).toEqual({
      kind: 'shop',
      text: 'Shop note',
    })
  })

  it('names the bill’s own rate once the shop VAT changed', () => {
    expect(billPriceNote(bill({ vatMode: 'shop', vatRate: 19 }), shop(0))).toEqual({
      kind: 'vat',
      rate: 19,
    })
    expect(billPriceNote(bill({ vatMode: 'shop', vatRate: 0 }), shop(19))).toEqual({
      kind: 'vat',
      rate: 0,
    })
    expect(billPriceNote(bill({ vatMode: 'shop', vatRate: null }), shop(19))).toEqual({
      kind: 'vat',
      rate: 0,
    })
  })

  it('keeps the reverse-charge note whatever the shop charges', () => {
    for (const rate of [0, 19] as const)
      expect(billPriceNote(bill({ vatMode: 'reverse_charge', vatRate: 0 }), shop(rate))).toEqual({
        kind: 'reverseCharge',
      })
  })
})

describe('waiting for Stripe after the return', () => {
  it('waits while the newest Stripe payment is open or pending', () => {
    expect(billAwaitingStripe(bill({ payments: [payment('open')] }))).toBe(true)
    expect(billAwaitingStripe(bill({ payments: [payment('pending')] }))).toBe(true)
    expect(billAwaitingStripe(bill({ payments: [payment('expired'), payment('open')] }))).toBe(true)
  })

  it('stops once the newest payment is settled, or when there is none', () => {
    expect(billAwaitingStripe(bill())).toBe(false)
    expect(billAwaitingStripe(bill({ ...paid, payments: [payment('paid')] }))).toBe(false)
    expect(billAwaitingStripe(bill({ payments: [payment('open'), payment('expired')] }))).toBe(
      false,
    )
    expect(billAwaitingStripe(bill({ payments: [payment('failed')] }))).toBe(false)
  })
})

describe('the date a bill was paid', () => {
  it('is the latest Stripe or bank payment', () => {
    expect(
      billPaidOn(
        bill({
          ...paid,
          payments: [payment('paid', { amount: 24748, paidAt: '2026-11-25T10:00:00Z' })],
          manualPayments: [transfer(10000, '2026-11-20T00:00:00Z')],
        }),
      ),
    ).toBe('2026-11-25T10:00:00Z')
    expect(
      billPaidOn(
        bill({
          ...paid,
          payments: [payment('expired', { paidAt: null })],
          manualPayments: [transfer(34748, '2026-11-27T00:00:00Z')],
        }),
      ),
    ).toBe('2026-11-27T00:00:00Z')
  })

  it('is unknown without a payment', () => {
    expect(billPaidOn(bill())).toBeNull()
    expect(billPaidOn(bill({ payments: [payment('open')] }))).toBeNull()
  })
})
