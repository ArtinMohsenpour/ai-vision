import { discountAmount, type DiscountTerms } from './discount'
import {
  OfferChangedError,
  type Answers,
  type Charge,
  type ChosenAnswer,
  type MaintenancePlan,
  type MaintenanceQuote,
  type OrderQuote,
  type OrderingConfig,
  type PaymentKind,
  type QuoteLine,
  type VatRate,
} from './types'

export const MAX_EXTRAS = 30

const EXTRA_ID = /^[A-Za-z0-9_-]{1,40}$/

/** Extra IDs from a URL or form value: trimmed, valid, unique, at most MAX_EXTRAS. */
export function parseExtraIds(value: unknown): string[] {
  if (typeof value !== 'string') return []
  const ids: string[] = []
  for (const part of value.split(',')) {
    const id = part.trim()
    if (EXTRA_ID.test(id) && !ids.includes(id)) ids.push(id)
    if (ids.length === MAX_EXTRAS) break
  }
  return ids
}

export const MAX_QUESTIONS = 6
// Never usable as object keys for answers.
const RESERVED = new Set(['__proto__', 'constructor', 'prototype'])

/**
 * Answers from a URL or form value ("question:answer,question:answer"): valid IDs only, the first
 * answer per question wins, at most MAX_QUESTIONS. Whether they exist is checked when pricing.
 */
export function parseAnswers(value: unknown): Answers {
  const answers: Answers = {}
  if (typeof value !== 'string') return answers
  for (const part of value.split(',')) {
    const pair = part.trim().split(':')
    if (pair.length !== 2) continue
    const [question, answer] = pair
    if (!EXTRA_ID.test(question) || !EXTRA_ID.test(answer) || RESERVED.has(question)) continue
    if (Object.hasOwn(answers, question)) continue
    answers[question] = answer
    if (Object.keys(answers).length === MAX_QUESTIONS) break
  }
  return answers
}

/** The URL and form form of answers ('' for none); parseAnswers reads it back. */
export function answersParam(answers: Answers): string {
  return Object.entries(answers)
    .map(([question, answer]) => `${question}:${answer}`)
    .join(',')
}

const answerTo = (question: OrderingConfig['questions'][number], answers: Answers) =>
  Object.hasOwn(answers, question.id)
    ? question.answers.find((answer) => answer.id === answers[question.id])
    : undefined

/** IDs of active questions without a valid answer, in the order they are asked. */
export function unansweredQuestions(config: OrderingConfig, answers: Answers): string[] {
  return config.questions
    .filter((question) => question.active && !answerTo(question, answers))
    .map((question) => question.id)
}

/** The chosen answers in question order. Throws for unknown or inactive questions or answers. */
export function chooseAnswers(config: OrderingConfig, answers: Answers): ChosenAnswer[] {
  for (const questionId of Object.keys(answers)) {
    const question = config.questions.find((entry) => entry.id === questionId && entry.active)
    if (!question || !answerTo(question, answers))
      throw new OfferChangedError(`Answer to ${questionId} is not available`)
  }
  return config.questions.flatMap((question) => {
    const answer = question.active ? answerTo(question, answers) : undefined
    return answer
      ? [
          {
            questionId: question.id,
            question: question.question,
            answerId: answer.id,
            label: answer.label,
            price: answer.price,
            days: answer.days,
            recurring: answer.recurring,
            ...(question.isHosting ? { isHosting: true } : {}),
          },
        ]
      : []
  })
}

/** Only explicitly configured hosting prices belong in the project subscription or annual bill. */
export function hostingPrices(answers: OrderQuote['answers']) {
  let monthly = 0
  let yearly = 0
  for (const { isHosting, recurring } of answers) {
    if (!isHosting || !recurring) continue
    if (recurring.interval === 'month') monthly += recurring.amount
    else yearly += recurring.amount
  }
  return { monthly, yearly }
}

/** The maintenance plan from a URL or form value; anything unknown means none. */
export function parseMaintenancePlan(value: unknown): MaintenancePlan {
  return value === 'basic' || value === 'plus' ? value : 'none'
}

/**
 * Monthly maintenance for a chosen plan, from the published prices:
 * - basic: the service's starting price plus the add-on of every chosen extra that has one;
 * - plus: one price that covers every extra.
 * Null for "none". Throws when the plan is not (or no longer) offered.
 */
export function quoteMaintenance(
  config: OrderingConfig,
  extraIds: readonly string[],
  plan: MaintenancePlan,
): MaintenanceQuote | null {
  if (plan === 'none') return null
  const { basic, plus, plusHours } = config.maintenance
  if (plan === 'plus') {
    if (plus === null) throw new OfferChangedError('Maintenance Plus is not offered')
    return { plan, monthly: plus, plusHours }
  }
  if (basic === null) throw new OfferChangedError('Maintenance is not offered')
  const chosen = new Set(extraIds)
  const addOns = config.extras
    .filter((extra) => extra.active && chosen.has(extra.id))
    .reduce((sum, extra) => sum + extra.maintenanceSurcharge, 0)
  return { plan, monthly: basic + addOns, plusHours: null }
}

/** VAT on one net amount, rounded half up to whole cents. */
export function vatFor(net: number, rate: VatRate): number {
  return Math.round((net * rate) / 100)
}

/**
 * Prices an order from the published configuration. Never trusts amounts from the browser.
 * Answers may be incomplete (the order page quotes while the customer is still choosing);
 * checkout checks unansweredQuestions() separately. Recurring answer prices are listed in
 * `answers` but never added to the total. A discount code comes off the one-off net subtotal,
 * before VAT and the deposit; maintenance and recurring prices are never discounted.
 */
export function quoteOrder(
  config: OrderingConfig,
  extraIds: readonly string[],
  vatRate: VatRate,
  answers: Answers = {},
  discountTerms: DiscountTerms | null = null,
): OrderQuote {
  if (config.mode !== 'order') throw new OfferChangedError('The service cannot be ordered online')
  const chosen = chooseAnswers(config, answers)
  const selected = new Set(extraIds)
  for (const id of selected) {
    if (!config.extras.some((extra) => extra.id === id && extra.active))
      throw new OfferChangedError(`Extra ${id} is not available`)
  }
  const lines: QuoteLine[] = [
    {
      kind: 'base',
      id: null,
      title: config.baseName,
      net: config.basePrice,
      days: config.baseDays,
    },
    ...chosen
      .filter((answer) => answer.price > 0)
      .map((answer) => ({
        kind: 'answer' as const,
        id: answer.answerId,
        title: answer.label,
        net: answer.price,
        days: answer.days,
      })),
    ...config.extras
      .filter((extra) => selected.has(extra.id))
      .map((extra) => ({
        kind: 'extra' as const,
        id: extra.id,
        title: extra.title,
        net: extra.price,
        days: extra.days,
      })),
  ]
  const subtotal = lines.reduce((sum, line) => sum + line.net, 0)
  const discount = discountTerms
    ? { ...discountTerms, amount: discountAmount(subtotal, discountTerms) }
    : null
  const net = subtotal - (discount?.amount ?? 0)
  const percent = config.depositPercent ?? 0
  const depositPercent = percent > 0 && percent < 100 ? percent : 0
  const depositNet = depositPercent ? Math.round((net * depositPercent) / 100) : 0
  // VAT is rounded per line; the discount counts as one negative line.
  const vat = depositPercent
    ? vatFor(depositNet, vatRate) + vatFor(net - depositNet, vatRate)
    : lines.reduce((sum, line) => sum + vatFor(line.net, vatRate), 0) -
      vatFor(discount?.amount ?? 0, vatRate)
  // Free answers can still take time (their days are not on a line).
  const freeAnswerDays = chosen
    .filter((answer) => answer.price === 0)
    .reduce((sum, answer) => sum + answer.days, 0)
  return {
    lines,
    answers: chosen,
    vatRate,
    subtotal,
    discount,
    depositPercent,
    depositNet,
    vat,
    total: net + vat,
    deliveryDays: lines.reduce((sum, line) => sum + line.days, freeAnswerDays),
  }
}

export type ChargeNames = {
  orderNumber: string
  serviceTitle: string
  vatLabel: string
  depositLabel: string
  balanceLabel: string
  discountLabel: string
}

/** The line items Stripe Checkout receives for one payment of an order. */
export function chargeFor(
  quote: OrderQuote,
  kind: PaymentKind,
  names: ChargeNames,
  balanceGross = 0,
): Charge {
  let lines: Charge['lines']
  let discount: Charge['discount'] = null
  if (kind === 'balance') {
    lines = [{ name: `${names.balanceLabel} · ${names.orderNumber}`, amount: balanceGross }]
  } else if (kind === 'deposit') {
    lines = [
      {
        name: `${names.depositLabel} ${quote.depositPercent}% · ${names.orderNumber} · ${names.serviceTitle}`,
        amount: quote.depositNet,
      },
    ]
    const vat = vatFor(quote.depositNet, quote.vatRate)
    if (vat > 0) lines.push({ name: names.vatLabel, amount: vat })
  } else {
    // Itemized at list prices; Stripe takes the discount off as a one-time coupon.
    lines = quote.lines.map((line) => ({ name: line.title, amount: line.net }))
    if (quote.vat > 0) lines.push({ name: names.vatLabel, amount: quote.vat })
    if (quote.discount?.amount)
      discount = {
        name: `${names.discountLabel} ${quote.discount.code}`,
        amount: quote.discount.amount,
      }
  }
  const total = lines.reduce((sum, line) => sum + line.amount, 0) - (discount?.amount ?? 0)
  return { label: kind, lines, discount, total }
}
