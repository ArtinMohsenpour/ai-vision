import { berlinDay } from '@/lib/shop/discount'
import { vatRateOf } from '@/lib/shop/config'
import type { VatRate } from '@/lib/shop/types'
import type { Bill, Customer, Order } from '@/payload-types'
import type {
  Amounts,
  Buyer,
  Deduction,
  DocumentParts,
  InvoiceData,
  InvoiceKind,
  RecurringItem,
  Seller,
  ServiceDate,
  TaxNote,
} from './types'

/** Net and VAT inside a gross amount; the net is rounded half up, VAT takes the rest. */
export function splitGross(gross: number, rate: VatRate): Amounts {
  const net = Math.round((gross * 100) / (100 + rate))
  return { net, vat: gross - net, gross }
}

/**
 * What a payment of `amount` completes on a document of `total`, after `invoicedBefore` was
 * already invoiced: all of it at once, a part, the rest, or more than is owed.
 */
export function invoiceKindFor(
  total: number,
  invoicedBefore: number,
  amount: number,
): InvoiceKind | 'overpaid' {
  if (amount <= 0 || invoicedBefore + amount > total) return 'overpaid'
  if (invoicedBefore + amount < total) return 'deposit'
  return invoicedBefore === 0 ? 'invoice' : 'final'
}

/**
 * The tax note an invoice may carry. A small business (§ 19 UStG) charges no VAT and no reverse
 * charge; any other business charges 19 % or, for reverse charge, none. Anything else would put
 * a wrong tax statement on a permanent document.
 */
export function taxTreatment(
  smallBusiness: boolean,
  vatRate: VatRate,
  reverseCharge: boolean,
): { note: TaxNote } | { problem: 'taxMismatch' } {
  if (smallBusiness) return vatRate === 0 && !reverseCharge ? { note: 'smallBusiness' } : mismatch
  if (reverseCharge) return vatRate === 0 ? { note: 'reverseCharge' } : mismatch
  return vatRate === 19 ? { note: null } : mismatch
}
const mismatch = { problem: 'taxMismatch' } as const

const text = (value: string | null | undefined) => value?.trim() || null
const isGermany = (country: string | null) =>
  !country || ['de', 'deu', 'deutschland', 'germany'].includes(country.toLowerCase())

/**
 * Who the invoice is addressed to: the billing details from Stripe when they have an address,
 * otherwise the customer's profile. Null when neither has a name or company and a full address.
 */
export function buyerFrom(
  billing: Order['billing'] | Bill['billing'] | null | undefined,
  customer: Customer,
): Buyer | null {
  const fromStripe = Boolean(text(billing?.line1))
  const name = fromStripe
    ? text(billing?.name)
    : text(`${customer.firstName ?? ''} ${customer.lastName ?? ''}`)
  const company = fromStripe ? text(billing?.company) : text(customer.company)
  const street = fromStripe
    ? [text(billing?.line1), text(billing?.line2)]
    : [text(customer.address?.street)]
  const postalCode = text(fromStripe ? billing?.postalCode : customer.address?.postalCode)
  const city = text(fromStripe ? billing?.city : customer.address?.city)
  const country = text(fromStripe ? billing?.country : customer.address?.country)
  const lines = street.filter((line): line is string => Boolean(line))
  if (!(name || company) || !lines.length || !postalCode || !city) return null
  return {
    name: name ?? company!,
    company,
    address: [...lines, `${postalCode} ${city}`, ...(isGermany(country) ? [] : [country!])],
    vatId: text(fromStripe ? billing?.vatId : null) ?? text(customer.vatId),
    customerNumber: `K-${String(customer.id).padStart(4, '0')}`,
  }
}

/** The day `days` working days (Monday–Friday) after a Berlin calendar day. */
function addWorkingDays(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`)
  let left = days
  while (left > 0) {
    date.setUTCDate(date.getUTCDate() + 1)
    if (date.getUTCDay() !== 0 && date.getUTCDay() !== 6) left -= 1
  }
  return date.toISOString().slice(0, 10)
}

/**
 * The service date (§ 14 (4) Nr. 6 UStG). Bills: their service period, else the span of their
 * line dates, else the invoice date. Orders paid before delivery: prepaid until the expected
 * delivery; the final invoice, or a payment after delivery: the invoice date.
 */
export function serviceDateFor(
  target: { type: 'order'; order: Order } | { type: 'bill'; bill: Bill },
  kind: InvoiceKind,
): ServiceDate {
  if (target.type === 'bill') {
    const { servicePeriod, lines } = target.bill
    if (servicePeriod?.from || servicePeriod?.until) {
      const from = berlinDay(servicePeriod.from ?? servicePeriod.until!)
      const until = berlinDay(servicePeriod.until ?? servicePeriod.from!)
      return { kind: 'period', from, until }
    }
    const days = (lines ?? [])
      .flatMap((line) => (line.workDate ? [berlinDay(line.workDate)] : []))
      .sort()
    return days.length
      ? { kind: 'period', from: days[0], until: days.at(-1)! }
      : { kind: 'invoiceDate' }
  }
  // The final invoice, or any payment once the work is delivered: no "paid in advance".
  if (
    kind === 'final' ||
    target.order.status === 'delivered' ||
    target.order.status === 'completed'
  )
    return { kind: 'invoiceDate' }
  const ordered = berlinDay(target.order.createdAt)
  return {
    kind: 'prepaid',
    until: addWorkingDays(ordered, target.order.snapshot.deliveryDays ?? 0),
  }
}

const positive = (value: number | null | undefined) =>
  typeof value === 'number' && value > 0 ? value : 0

function discountOf(
  discount:
    { code?: string | null; percent?: number | null; amount?: number | null } | null | undefined,
) {
  return discount?.code && positive(discount.amount)
    ? { code: discount.code, percent: discount.percent ?? 0, amount: discount.amount! }
    : null
}

/** An order's one-off items, its discount and the prices billed after launch. */
export function orderParts(order: Order): DocumentParts {
  const snapshot = order.snapshot
  const answers = snapshot.answers ?? []
  const discount = discountOf(snapshot.discount)
  const recurring: RecurringItem[] = [
    ...answers.flatMap((answer) =>
      positive(answer.recurringPrice)
        ? [
            {
              kind: 'answer' as const,
              title: answer.answer ?? '',
              amount: answer.recurringPrice!,
              interval:
                answer.recurringInterval === 'year' ? ('year' as const) : ('month' as const),
            },
          ]
        : [],
    ),
    ...((snapshot.maintenancePlan === 'basic' || snapshot.maintenancePlan === 'plus') &&
    positive(snapshot.maintenanceMonthly)
      ? [
          {
            kind: 'maintenance' as const,
            plan: snapshot.maintenancePlan,
            amount: snapshot.maintenanceMonthly!,
            interval: 'month' as const,
          },
        ]
      : []),
  ]
  const vat = snapshot.vat ?? 0
  return {
    reference: {
      type: 'order',
      number: order.number ?? `#${order.id}`,
      title: snapshot.serviceTitle ?? '',
      date: berlinDay(order.createdAt),
    },
    lines: [
      {
        title: snapshot.baseName ?? snapshot.serviceTitle ?? '',
        hours: null,
        rate: null,
        net: snapshot.basePrice ?? 0,
      },
      ...answers
        .filter((answer) => positive(answer.price))
        .map((answer) => ({
          title: answer.answer ?? '',
          hours: null,
          rate: null,
          net: answer.price!,
        })),
      ...(snapshot.extras ?? []).map((extra) => ({
        title: extra.title ?? '',
        hours: null,
        rate: null,
        net: extra.price ?? 0,
      })),
    ],
    discount,
    recurring,
    vatRate: vatRateOf(String(snapshot.vatRate ?? 0)),
    reverseCharge: false,
    document: { net: snapshot.total - vat, vat, gross: snapshot.total },
    depositPercent: positive(snapshot.depositPercent) || null,
  }
}

/** A bill's lines (hours × rate or fixed) and its discount. */
export function billParts(bill: Bill): DocumentParts {
  const total = bill.total ?? 0
  const vat = bill.vat ?? 0
  return {
    reference: {
      type: 'bill',
      number: bill.number ?? `#${bill.id}`,
      title: bill.title,
      date: berlinDay(bill.sentAt ?? bill.createdAt),
    },
    lines: bill.lines.map((line) => ({
      title: line.title,
      hours: line.pricing === 'hourly' ? (line.hours ?? null) : null,
      rate: line.pricing === 'hourly' ? (line.hourlyRate ?? null) : null,
      net: line.lineTotal ?? 0,
    })),
    discount: discountOf(bill.discount),
    recurring: [],
    vatRate: vatRateOf(String(bill.vatRate ?? 0)),
    reverseCharge: bill.vatMode === 'reverse_charge',
    document: { net: total - vat, vat, gross: total },
    depositPercent: null,
  }
}

export type ComposeInput = {
  kind: InvoiceKind
  number: string
  testMode: boolean
  locale: 'de' | 'en'
  issuedAt: string
  paidAt: string
  paymentMethod: InvoiceData['paymentMethod']
  seller: Seller
  buyer: Buyer
  parts: DocumentParts
  taxNote: TaxNote
  earlier: Deduction[]
  /** Gross cents of this payment. */
  amount: number
  /** The order's deposit net, when this payment is that deposit. */
  depositNet?: number
  serviceDate: ServiceDate
}

/**
 * The invoice snapshot for one payment. A single invoice bills the whole document; an advance
 * invoice bills this payment; a final invoice bills the whole document less the earlier invoices
 * (net and VAT), the gross being exactly this payment.
 */
export function composeInvoice(input: ComposeInput): InvoiceData {
  const { parts, amount } = input
  let due: Amounts
  if (input.kind === 'invoice') due = parts.document
  else if (input.kind === 'deposit')
    due =
      input.depositNet !== undefined
        ? { net: input.depositNet, vat: amount - input.depositNet, gross: amount }
        : splitGross(amount, parts.vatRate)
  else {
    const net = input.earlier.reduce((sum, entry) => sum - entry.amounts.net, parts.document.net)
    // Rounding of earlier partial payments ends up in the VAT; the gross is what was paid.
    due = { net, vat: amount - net, gross: amount }
  }
  return {
    ...parts,
    version: 1,
    kind: input.kind,
    number: input.number,
    testMode: input.testMode,
    locale: input.locale,
    issuedAt: input.issuedAt,
    paidAt: input.paidAt,
    paymentMethod: input.paymentMethod,
    seller: input.seller,
    buyer: input.buyer,
    taxNote: input.taxNote,
    deductions: input.earlier,
    due,
    serviceDate: input.serviceDate,
  }
}
