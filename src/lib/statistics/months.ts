/** Month arithmetic for the statistics page. A month is `YYYY-MM` in Berlin time. */

const berlinMonth = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Berlin',
  year: 'numeric',
  month: '2-digit',
})

export const monthOf = (date: Date | string): string => {
  const parts = berlinMonth.formatToParts(new Date(date))
  const part = (type: 'year' | 'month') => parts.find((entry) => entry.type === type)!.value
  return `${part('year')}-${part('month')}`
}

/** The last `count` months, oldest first, ending with the month of `now`. */
export function lastMonths(now: Date, count: number): string[] {
  const [year, month] = monthOf(now).split('-').map(Number)
  return Array.from({ length: count }, (_, index) =>
    new Date(Date.UTC(year, month - 1 - (count - 1 - index), 1)).toISOString().slice(0, 7),
  )
}

function sumByMonth(entries: Iterable<{ date: string; value: number }>, months: string[]) {
  const sums = new Map(months.map((month) => [month, 0]))
  for (const { date, value } of entries) {
    const month = monthOf(date)
    const sum = sums.get(month)
    if (sum !== undefined) sums.set(month, sum + value)
  }
  return months.map((month) => sums.get(month)!)
}

export const countByMonth = (dates: string[], months: string[]): number[] =>
  sumByMonth(
    dates.map((date) => ({ date, value: 1 })),
    months,
  )

export type PaidDocument = {
  updatedAt: string
  payments?:
    | {
        status: string
        amount: number
        refunded?: number | null
        paidAt?: string | null
        checkoutSessionId?: string | null
      }[]
    | null
  manualPayments?: { amount?: number | null; date: string; testMode?: boolean | null }[] | null
}

/**
 * Money received per month in gross cents: paid Stripe payments and payments recorded by hand.
 * Refunds have no date of their own, so they reduce the month of their payment. Test payments
 * are recognized the same way as for invoices (src/lib/invoices/issue.ts).
 */
export function paymentsByMonth(
  documents: PaidDocument[],
  months: string[],
  includeTest: boolean,
): number[] {
  return sumByMonth(
    documents.flatMap((doc) => [
      ...(doc.payments ?? [])
        .filter(
          (payment) =>
            payment.status === 'paid' &&
            (includeTest || payment.checkoutSessionId?.startsWith('cs_live_')),
        )
        .map((payment) => ({
          date: payment.paidAt ?? doc.updatedAt,
          value: payment.amount - (payment.refunded ?? 0),
        })),
      ...(doc.manualPayments ?? [])
        .filter((payment) => includeTest || payment.testMode === false)
        .map((payment) => ({ date: payment.date, value: payment.amount ?? 0 })),
    ]),
    months,
  )
}
