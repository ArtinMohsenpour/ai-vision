import { describe, expect, it } from 'vitest'

import { formatEuros, parseEuros } from '@/lib/shop/money'
import { paymentState } from '@/lib/shop/payment-state'
import {
  answersParam,
  chargeFor,
  MAX_QUESTIONS,
  parseAnswers,
  parseExtraIds,
  parseMaintenancePlan,
  quoteMaintenance,
  quoteOrder,
  unansweredQuestions,
  vatFor,
} from '@/lib/shop/pricing'
import {
  OfferChangedError,
  type Answers,
  type OrderingConfig,
  type PaymentEntry,
} from '@/lib/shop/types'

const names = {
  orderNumber: 'R-2026-0001',
  serviceTitle: 'Website',
  vatLabel: 'VAT 19%',
  depositLabel: 'Deposit',
  balanceLabel: 'Remaining balance',
  discountLabel: 'Discount code',
}

const config: OrderingConfig = {
  mode: 'order',
  baseName: 'Simple website',
  basePrice: 20000,
  baseDays: 7,
  depositPercent: null,
  questions: [],
  extras: [
    { id: 'cms', title: 'CMS', price: 35000, days: 5, active: true, maintenanceSurcharge: 2000 },
    { id: 'chat', title: 'AI chatbot', price: 45050, days: 4, active: true, maintenanceSurcharge: 0 },
    { id: 'old', title: 'Old', price: 100, days: 1, active: false, maintenanceSurcharge: 2000 },
  ],
  maintenance: { basic: 5000, plus: 20000, plusHours: 2 },
}

const withQuestions: OrderingConfig = {
  ...config,
  questions: [
    {
      id: 'design',
      question: 'Design',
      active: true,
      answers: [
        { id: 'simple', label: 'Simple design', price: 0, days: 0, recurring: null },
        { id: 'custom', label: 'Custom design', price: 90000, days: 5, recurring: null },
      ],
    },
    {
      id: 'hosting',
      question: 'Domain and hosting',
      active: true,
      answers: [
        { id: 'self', label: "I'll take care of it", price: 0, days: 0, recurring: null },
        { id: 'monthly', label: 'Hosting monthly', price: 0, days: 1, recurring: { amount: 1500, interval: 'month' } },
        { id: 'yearly', label: 'Hosting yearly', price: 0, days: 0, recurring: { amount: 15000, interval: 'year' } },
      ],
    },
    {
      id: 'old',
      question: 'Old question',
      active: false,
      answers: [
        { id: 'x', label: 'X', price: 100, days: 0, recurring: null },
        { id: 'y', label: 'Y', price: 0, days: 0, recurring: null },
      ],
    },
  ],
}

describe('order questions', () => {
  it('adds one-off answers after the base, before extras, and counts all answer days', () => {
    const quote = quoteOrder(withQuestions, ['cms'], 0, { design: 'custom', hosting: 'monthly' })
    expect(quote.lines.map((line) => [line.kind, line.id])).toEqual([
      ['base', null],
      ['answer', 'custom'],
      ['extra', 'cms'],
    ])
    expect(quote.subtotal).toBe(20000 + 90000 + 35000)
    expect(quote.deliveryDays).toBe(7 + 5 + 1 + 5)
    expect(quote.answers.map((answer) => [answer.questionId, answer.answerId, answer.label])).toEqual([
      ['design', 'custom', 'Custom design'],
      ['hosting', 'monthly', 'Hosting monthly'],
    ])
    expect(quote.answers[1]).toMatchObject({
      question: 'Domain and hosting',
      price: 0,
      recurring: { amount: 1500, interval: 'month' },
    })
  })

  it('keeps recurring prices out of the total and the Stripe lines', () => {
    const quote = quoteOrder(withQuestions, [], 19, { design: 'simple', hosting: 'yearly' })
    expect(quote.total).toBe(20000 + vatFor(20000, 19))
    expect(chargeFor(quote, 'full', names).lines.map((line) => line.name)).toEqual([
      'Simple website',
      'VAT 19%',
    ])
    expect(quote.answers.map((answer) => answer.recurring)).toEqual([
      null,
      { amount: 15000, interval: 'year' },
    ])
  })

  it('charges an answer with a one-off price and lists it as a Stripe line', () => {
    const quote = quoteOrder(withQuestions, [], 0, { design: 'custom', hosting: 'self' })
    expect(chargeFor(quote, 'full', names).lines).toEqual([
      { name: 'Simple website', amount: 20000 },
      { name: 'Custom design', amount: 90000 },
    ])
  })

  it('lists unanswered active questions only', () => {
    expect(unansweredQuestions(withQuestions, {})).toEqual(['design', 'hosting'])
    expect(unansweredQuestions(withQuestions, { design: 'simple' })).toEqual(['hosting'])
    expect(unansweredQuestions(withQuestions, { design: 'simple', hosting: 'self' })).toEqual([])
    expect(unansweredQuestions(config, {})).toEqual([])
  })

  it('rejects unknown questions, unknown answers and inactive questions', () => {
    const cases: Answers[] = [{ nope: 'simple' }, { design: 'nope' }, { design: 'self' }, { old: 'x' }]
    for (const answers of cases)
      expect(() => quoteOrder(withQuestions, [], 0, answers)).toThrow(OfferChangedError)
  })

  it('quotes a partial selection for display without throwing', () => {
    expect(quoteOrder(withQuestions, [], 0, { design: 'custom' }).subtotal).toBe(110000)
    expect(quoteOrder(withQuestions, [], 0).answers).toEqual([])
  })

  it('parses answers defensively and round-trips them', () => {
    expect(parseAnswers('design:custom, hosting:monthly,design:simple,bad,x:y:z,a b:c')).toEqual({
      design: 'custom',
      hosting: 'monthly',
    })
    const many = Array.from({ length: 50 }, (_, index) => `q${index}:a`).join(',')
    expect(Object.keys(parseAnswers(many))).toHaveLength(MAX_QUESTIONS)
    expect(parseAnswers(answersParam({ design: 'custom', hosting: 'self' }))).toEqual({
      design: 'custom',
      hosting: 'self',
    })
    expect(answersParam({})).toBe('')
    expect(parseAnswers(null)).toEqual({})
    expect(parseAnswers('__proto__:x,constructor:y')).toEqual({})
  })
})

describe('maintenance plans', () => {
  it('prices the basic plan from its start price plus the add-ons of chosen, active extras', () => {
    expect(quoteMaintenance(config, [], 'basic')).toEqual({ plan: 'basic', monthly: 5000, plusHours: null })
    expect(quoteMaintenance(config, ['cms', 'chat'], 'basic')?.monthly).toBe(7000)
    // An inactive extra never adds to the plan, even if its ID is sent.
    expect(quoteMaintenance(config, ['old'], 'basic')?.monthly).toBe(5000)
  })

  it('prices Plus at one price for every extra, with its free hours', () => {
    expect(quoteMaintenance(config, ['cms', 'chat'], 'plus')).toEqual({ plan: 'plus', monthly: 20000, plusHours: 2 })
  })

  it('returns nothing for no plan and rejects plans the service does not offer', () => {
    expect(quoteMaintenance(config, ['cms'], 'none')).toBeNull()
    const noPlus = { ...config, maintenance: { basic: 5000, plus: null, plusHours: null } }
    expect(() => quoteMaintenance(noPlus, [], 'plus')).toThrow(OfferChangedError)
    const noPlans = { ...config, maintenance: { basic: null, plus: null, plusHours: null } }
    expect(() => quoteMaintenance(noPlans, [], 'basic')).toThrow(OfferChangedError)
  })

  it('reads only known plan names from a URL or form', () => {
    expect(parseMaintenancePlan('plus')).toBe('plus')
    expect(parseMaintenancePlan('basic')).toBe('basic')
    expect(parseMaintenancePlan('gold')).toBe('none')
    expect(parseMaintenancePlan(null)).toBe('none')
  })
})

describe('shop pricing', () => {
  it('quotes base plus extras in config order with summed days', () => {
    const quote = quoteOrder(config, ['chat', 'cms'], 0)
    expect(quote.lines.map((line) => line.id)).toEqual([null, 'cms', 'chat'])
    expect([quote.subtotal, quote.vat, quote.total, quote.deliveryDays]).toEqual([
      100050, 0, 100050, 16,
    ])
  })

  it('rounds VAT per line half up', () => {
    // 450.50 € × 19 % = 85.595 € → 85.60 €
    expect(quoteOrder(config, ['chat'], 19).vat).toBe(3800 + 8560)
  })

  it('charges every line plus one VAT line when paying in full', () => {
    const charge = chargeFor(quoteOrder(config, ['cms'], 19), 'full', names)
    expect(charge.lines).toEqual([
      { name: 'Simple website', amount: 20000 },
      { name: 'CMS', amount: 35000 },
      { name: 'VAT 19%', amount: 10450 },
    ])
    expect(charge.total).toBe(65450)
    expect(chargeFor(quoteOrder(config, ['cms'], 0), 'full', names).lines).toHaveLength(2)
  })

  it('splits a deposit and its VAT', () => {
    const quote = quoteOrder({ ...config, depositPercent: 30 }, ['cms'], 19)
    expect(quote.depositNet).toBe(16500)
    expect(quote.vat).toBe(vatFor(16500, 19) + vatFor(38500, 19))
    expect(quote.total).toBe(55000 + quote.vat)
    const charge = chargeFor(quote, 'deposit', names)
    expect(charge.lines).toEqual([
      { name: 'Deposit 30% · R-2026-0001 · Website', amount: 16500 },
      { name: 'VAT 19%', amount: 3135 },
    ])
    expect(charge.total).toBe(16500 + 3135)
  })

  it('treats 0, 100 and no deposit as paying in full', () => {
    for (const depositPercent of [0, 100, null])
      expect(quoteOrder({ ...config, depositPercent }, [], 19).depositPercent).toBe(0)
  })

  it('charges the remaining gross amount as one balance line', () => {
    const quote = quoteOrder({ ...config, depositPercent: 30 }, ['cms'], 19)
    expect(chargeFor(quote, 'balance', names, 45815)).toEqual({
      label: 'balance',
      lines: [{ name: 'Remaining balance · R-2026-0001', amount: 45815 }],
      discount: null,
      total: 45815,
    })
  })

  it('refuses unknown, inactive extras and closed services', () => {
    expect(() => quoteOrder(config, ['old'], 0)).toThrow(OfferChangedError)
    expect(() => quoteOrder(config, ['nope'], 0)).toThrow(OfferChangedError)
    expect(() => quoteOrder({ ...config, mode: 'quote' }, [], 0)).toThrow(OfferChangedError)
    expect(() => quoteOrder({ ...config, mode: 'off' }, [], 0)).toThrow(OfferChangedError)
  })

  it('parses extra IDs defensively', () => {
    expect(parseExtraIds('cms,cms, chat,<x>')).toEqual(['cms', 'chat'])
    expect(parseExtraIds(Array.from({ length: 500 }, (_, i) => `e${i}`).join(','))).toHaveLength(30)
    expect(parseExtraIds(undefined)).toEqual([])
    expect(parseExtraIds('x'.repeat(5000))).toEqual([])
  })
})

describe('shop money', () => {
  it('parses euro input the German way', () => {
    expect(
      ['350', '350,5', '350,50', '350.50', '1.200,50', '1.200', '€ 99'].map(parseEuros),
    ).toEqual([35000, 35050, 35050, 35050, 120050, 120000, 9900])
  })

  it('rejects input it cannot read safely', () => {
    expect(['', '0', '-5', '3,505', 'abc', '1.20.3', '100001'].map(parseEuros)).toEqual([
      null,
      null,
      null,
      null,
      null,
      null,
      null,
    ])
  })

  it('formats euros without needless decimals', () => {
    expect(formatEuros(20000, 'en')).toBe('€200')
    expect(formatEuros(100000, 'en')).toBe('€1,000')
    expect(formatEuros(35050, 'en')).toBe('€350.50')
    // German formatting keeps the amount and the sign together with a non-breaking space.
    expect(formatEuros(120050, 'de')).toBe('1.200,50 €')
  })
})

describe('shop payment state', () => {
  const paid = (amount: number, refunded = 0): PaymentEntry => ({
    kind: 'deposit',
    status: 'paid',
    amount,
    refunded,
  })

  it('derives payment status from payments, manual payments and refunds', () => {
    expect(paymentState(1000, [], []).paymentStatus).toBe('unpaid')
    expect(paymentState(1000, [paid(300)], []).paymentStatus).toBe('deposit_paid')
    expect(paymentState(1000, [paid(300)], [{ amount: 700 }])).toMatchObject({
      paymentStatus: 'paid',
      balanceDue: 0,
      amountPaid: 1000,
    })
    expect(paymentState(1000, [paid(1000, 200)], []).paymentStatus).toBe('partially_refunded')
    expect(paymentState(1000, [paid(1000, 1000)], []).paymentStatus).toBe('refunded')
  })

  it('ignores payments that are not paid', () => {
    const open: PaymentEntry = { kind: 'full', status: 'open', amount: 1000, refunded: 0 }
    expect(paymentState(1000, [open], [])).toMatchObject({
      paymentStatus: 'unpaid',
      balanceDue: 1000,
    })
  })
})
