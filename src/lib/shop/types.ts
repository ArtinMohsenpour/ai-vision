/** Shop types. All amounts are integer cents (EUR). */

export type VatRate = 0 | 19
export type OrderingMode = 'off' | 'order' | 'quote'

export type ExtraConfig = {
  id: string
  title: string
  price: number
  days: number
  active: boolean
  /** Monthly amount added to the basic maintenance plan when this extra is chosen (0 = none). */
  maintenanceSurcharge: number
}

/** Maintenance after launch, chosen on the order page and billed monthly (not at checkout). */
export type MaintenancePlan = 'none' | 'basic' | 'plus'

/** Monthly maintenance prices of a service; null when that plan is not offered. */
export type MaintenanceConfig = {
  basic: number | null
  plus: number | null
  plusHours: number | null
}

/** The chosen plan with its monthly net price. */
export type MaintenanceQuote = {
  plan: Exclude<MaintenancePlan, 'none'>
  monthly: number
  plusHours: number | null
}

/** A price billed after launch (for example hosting), never charged at checkout. */
export type RecurringPrice = { amount: number; interval: 'month' | 'year' }

/** One answer to an order question. `price` is one-off (0 = no extra cost). */
export type AnswerConfig = {
  id: string
  label: string
  price: number
  days: number
  recurring: RecurringPrice | null
}

/** A question asked first on the order page ("Your project"). */
export type QuestionConfig = {
  id: string
  question: string
  active: boolean
  isHosting?: boolean
  answers: AnswerConfig[]
}

/** The customer's answers: question ID → answer ID. */
export type Answers = Record<string, string>

/** The ordering settings of one published service, as the price calculation needs them. */
export type OrderingConfig = {
  mode: OrderingMode
  baseName: string
  basePrice: number
  baseDays: number
  depositPercent: number | null
  questions: QuestionConfig[]
  extras: ExtraConfig[]
  maintenance: MaintenanceConfig
}

export type QuoteLine = {
  kind: 'base' | 'answer' | 'extra'
  id: string | null
  title: string
  net: number
  days: number
}

/** One answer the customer chose, with its prices at quote time. */
export type ChosenAnswer = {
  questionId: string
  question: string
  answerId: string
  label: string
  /** One-off net price (0 = no extra cost); part of the order total. */
  price: number
  days: number
  /** Billed after launch; never part of the order total. */
  recurring: RecurringPrice | null
  isHosting?: boolean
}

/** A discount code applied to an order or a bill, with the net amount it takes off. */
export type AppliedDiscount = {
  code: string
  percent: number
  maxAmount: number | null
  /** Net cents taken off the subtotal. */
  amount: number
}

export type OrderQuote = {
  /** Base, answers with a one-off price (in question order), then extras. */
  lines: QuoteLine[]
  /** Every chosen answer in question order, free ones included. */
  answers: ChosenAnswer[]
  vatRate: VatRate
  /** Sum of all net line amounts, before any discount. */
  subtotal: number
  /** The discount code, if any; its amount comes off the subtotal before VAT and deposit. */
  discount: AppliedDiscount | null
  /** 0 means the order is paid in full at checkout. */
  depositPercent: number
  /** A share of the discounted net amount. */
  depositNet: number
  vat: number
  /** What the customer pays in total: subtotal - discount + vat. */
  total: number
  deliveryDays: number
}

export type PaymentKind = 'full' | 'deposit' | 'balance'

/** What a Stripe Checkout Session pays for: an order or a bill (payment request). */
export type CheckoutReference = { type: 'order'; id: number } | { type: 'bill'; id: number }

/** A discount Stripe Checkout takes off its line items (as a one-time coupon). */
export type ChargeDiscount = { name: string; amount: number }

/** One Stripe payment: the line items sent to Checkout, an optional discount, and what Stripe charges. */
export type Charge = {
  label: PaymentKind
  lines: { name: string; amount: number }[]
  discount: ChargeDiscount | null
  /** Sum of the lines minus the discount. */
  total: number
}

export type PaymentEntry = {
  kind: PaymentKind
  status: 'open' | 'pending' | 'paid' | 'failed' | 'expired'
  amount: number
  refunded: number
}

export type PaymentStatus = 'unpaid' | 'deposit_paid' | 'paid' | 'refunded' | 'partially_refunded'

/** The service, an extra or ordering itself changed since the customer loaded the page. */
export class OfferChangedError extends Error {
  constructor(message = 'The offer changed') {
    super(message)
    this.name = 'OfferChangedError'
  }
}
