import { describe, expect, it } from 'vitest'

import {
  billParts,
  buyerFrom,
  composeInvoice,
  invoiceKindFor,
  orderParts,
  serviceDateFor,
  splitGross,
  taxTreatment,
} from '@/lib/invoices/compose'
import type { DocumentParts, Seller } from '@/lib/invoices/types'
import type { Bill, Customer, Order } from '@/payload-types'

const seller: Seller = {
  legalName: 'Rheino – Inhaber Max Mustermann',
  street: 'Rheinufer 1',
  postalCode: '50667',
  city: 'Köln',
  country: 'Deutschland',
  email: 'hallo@rheino.example',
  phone: null,
  website: null,
  taxNumber: '214/5000/1234',
  vatId: null,
  bankName: null,
  iban: 'DE02120300000000202051',
  bic: null,
  footerNote: null,
  smallBusiness: true,
}

const customer = {
  id: 7,
  firstName: 'Erika',
  lastName: 'Muster',
  company: 'Café Muster',
  address: { street: 'Domstraße 2', postalCode: '50668', city: 'Köln', country: 'DE' },
  vatId: null,
} as unknown as Customer

describe('invoice rules', () => {
  it('splits a gross amount into net and VAT', () => {
    expect(splitGross(119, 19)).toEqual({ net: 100, vat: 19, gross: 119 })
    expect(splitGross(5000, 0)).toEqual({ net: 5000, vat: 0, gross: 5000 })
    expect(splitGross(346290, 19)).toEqual({ net: 291000, vat: 55290, gross: 346290 })
  })

  it('names the invoice by what the payment completes', () => {
    expect(invoiceKindFor(100000, 0, 100000)).toBe('invoice')
    expect(invoiceKindFor(100000, 0, 30000)).toBe('deposit')
    expect(invoiceKindFor(100000, 30000, 70000)).toBe('final')
    expect(invoiceKindFor(100000, 100000, 500)).toBe('overpaid')
    expect(invoiceKindFor(100000, 30000, 80000)).toBe('overpaid')
  })

  it('prints only a tax note that matches the tax status', () => {
    expect(taxTreatment(true, 0, false)).toEqual({ note: 'smallBusiness' })
    expect(taxTreatment(false, 19, false)).toEqual({ note: null })
    expect(taxTreatment(false, 0, true)).toEqual({ note: 'reverseCharge' })
    for (const [small, rate, reverse] of [
      [true, 19, false],
      [false, 0, false],
      [true, 0, true],
    ] as const)
      expect(taxTreatment(small, rate, reverse)).toEqual({ problem: 'taxMismatch' })
  })

  const parts: DocumentParts = {
    reference: { type: 'order', number: 'R-2026-0042', title: 'Custom app', date: '2026-12-04' },
    lines: [{ title: 'Custom app', hours: null, rate: null, net: 1_000_000 }],
    discount: { code: 'APP50', percent: 50, amount: 30000 },
    recurring: [],
    vatRate: 19,
    reverseCharge: false,
    document: { net: 970000, vat: 184300, gross: 1154300 },
    depositPercent: 30,
  }
  const common = {
    testMode: false,
    locale: 'de' as const,
    issuedAt: '2026-12-07T10:00:00.000Z',
    paidAt: '2026-12-07T09:58:00.000Z',
    paymentMethod: 'stripe' as const,
    seller: { ...seller, smallBusiness: false },
    buyer: buyerFrom(null, customer)!,
    parts,
    taxNote: null,
    serviceDate: { kind: 'invoiceDate' as const },
  }

  it('charges the deposit on an advance invoice and deducts it on the final invoice', () => {
    const deposit = composeInvoice({
      ...common,
      kind: 'deposit',
      number: 'RE-2026-0001',
      earlier: [],
      amount: 346290,
      depositNet: 291000,
    })
    expect(deposit.due).toEqual({ net: 291000, vat: 55290, gross: 346290 })
    const final = composeInvoice({
      ...common,
      kind: 'final',
      number: 'RE-2026-0002',
      earlier: [{ number: deposit.number, issuedAt: deposit.issuedAt, amounts: deposit.due }],
      amount: 808010,
    })
    expect(final.due).toEqual({ net: 679000, vat: 129010, gross: 808010 })
    expect(final.deductions).toHaveLength(1)
    expect(final.deductions[0].number).toBe('RE-2026-0001')
  })

  it('charges the whole document on a single invoice', () => {
    const single = composeInvoice({
      ...common,
      kind: 'invoice',
      number: 'RE-2026-0003',
      earlier: [],
      amount: 1154300,
    })
    expect(single.due).toEqual(parts.document)
    expect(single).toMatchObject({ version: 1, kind: 'invoice', discount: parts.discount })
  })

  it('takes the buyer from Stripe billing, else from the profile', () => {
    const stripe = buyerFrom(
      {
        name: 'Erika Muster',
        company: 'Muster GmbH',
        line1: 'Hohe Straße 5',
        line2: null,
        postalCode: '50667',
        city: 'Köln',
        country: 'DE',
        vatId: 'DE123456789',
      },
      customer,
    )
    expect(stripe).toEqual({
      name: 'Erika Muster',
      company: 'Muster GmbH',
      address: ['Hohe Straße 5', '50667 Köln'],
      vatId: 'DE123456789',
      customerNumber: 'K-0007',
    })
    expect(buyerFrom({}, customer)).toMatchObject({
      company: 'Café Muster',
      address: ['Domstraße 2', '50668 Köln'],
    })
    expect(
      buyerFrom(null, { ...customer, address: { ...customer.address, city: '' } } as Customer),
    ).toBeNull()
  })

  it('dates the service from the bill, its lines or the invoice date', () => {
    const bill = {
      lines: [
        { title: 'A', pricing: 'fixed', amount: 100, workDate: '2026-12-03T12:00:00.000Z' },
        { title: 'B', pricing: 'fixed', amount: 100, workDate: '2026-12-01T12:00:00.000Z' },
      ],
    } as Bill
    expect(serviceDateFor({ type: 'bill', bill }, 'invoice')).toEqual({
      kind: 'period',
      from: '2026-12-01',
      until: '2026-12-03',
    })
    expect(
      serviceDateFor(
        {
          type: 'bill',
          bill: {
            ...bill,
            servicePeriod: { from: '2026-01-01T12:00:00.000Z', until: '2026-12-31T12:00:00.000Z' },
          } as Bill,
        },
        'invoice',
      ),
    ).toEqual({ kind: 'period', from: '2026-01-01', until: '2026-12-31' })
    expect(
      serviceDateFor({ type: 'bill', bill: { lines: [] } as unknown as Bill }, 'invoice'),
    ).toEqual({ kind: 'invoiceDate' })
    const order = {
      createdAt: '2026-12-04T10:00:00.000Z',
      snapshot: { total: 1, deliveryDays: 3 },
    } as Order
    expect(serviceDateFor({ type: 'order', order }, 'deposit')).toEqual({
      kind: 'prepaid',
      until: '2026-12-09',
    })
    expect(serviceDateFor({ type: 'order', order }, 'final')).toEqual({ kind: 'invoiceDate' })
    // Paid after delivery: no "paid in advance" statement.
    for (const status of ['delivered', 'completed'] as const)
      expect(serviceDateFor({ type: 'order', order: { ...order, status } }, 'invoice')).toEqual({
        kind: 'invoiceDate',
      })
  })

  it('lists an order with its discount and recurring prices', () => {
    const order = {
      number: 'R-2026-0042',
      createdAt: '2026-12-04T10:00:00.000Z',
      snapshot: {
        serviceTitle: 'Websites',
        baseName: 'Starter website',
        basePrice: 20000,
        extras: [{ title: 'CMS', price: 60000 }],
        answers: [
          { answer: 'Custom design', price: 90000 },
          { answer: 'Hosting yearly', price: 0, recurringPrice: 15000, recurringInterval: 'year' },
        ],
        subtotal: 170000,
        discount: { code: 'PREVIEW50', percent: 50, amount: 30000 },
        vatRate: 0,
        vat: 0,
        total: 140000,
        depositPercent: 20,
        maintenancePlan: 'plus',
        maintenanceMonthly: 20000,
      },
    } as unknown as Order
    const parts = orderParts(order)
    expect(parts.reference).toEqual({
      type: 'order',
      number: 'R-2026-0042',
      title: 'Websites',
      date: '2026-12-04',
    })
    expect(parts.lines.map((line) => [line.title, line.net])).toEqual([
      ['Starter website', 20000],
      ['Custom design', 90000],
      ['CMS', 60000],
    ])
    expect(parts.discount).toEqual({ code: 'PREVIEW50', percent: 50, amount: 30000 })
    expect(parts.document).toEqual({ net: 140000, vat: 0, gross: 140000 })
    expect(parts.recurring).toEqual([
      { kind: 'answer', title: 'Hosting yearly', amount: 15000, interval: 'year' },
      { kind: 'maintenance', plan: 'plus', amount: 20000, interval: 'month' },
    ])
  })

  it('lists a bill with hours, rates and its discount', () => {
    const bill = {
      number: 'Z-2026-0005',
      title: 'App development',
      sentAt: '2026-12-02T09:00:00.000Z',
      vatMode: 'reverse_charge',
      lines: [
        {
          title: 'Development',
          pricing: 'hourly',
          hours: 10,
          hourlyRate: 12000,
          lineTotal: 120000,
        },
        { title: 'Setup', pricing: 'fixed', amount: 5000, lineTotal: 5000 },
      ],
      subtotal: 125000,
      discount: { code: 'CHRISTMAS', percent: 15, amount: 18750 },
      vatRate: 0,
      vat: 0,
      total: 106250,
    } as unknown as Bill
    const parts = billParts(bill)
    expect(parts.lines).toEqual([
      { title: 'Development', hours: 10, rate: 12000, net: 120000 },
      { title: 'Setup', hours: null, rate: null, net: 5000 },
    ])
    expect(parts).toMatchObject({
      reverseCharge: true,
      depositPercent: null,
      document: { net: 106250, vat: 0, gross: 106250 },
      reference: {
        type: 'bill',
        number: 'Z-2026-0005',
        title: 'App development',
        date: '2026-12-02',
      },
    })
  })
})
