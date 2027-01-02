/** Free months of product subscriptions. Pure date rules, shared by checkout, account and emails. */

const DAY = 24 * 60 * 60 * 1000

/** The same day `months` later, or the last day of that month when it is shorter (31 Jan → 28 Feb). */
export function addMonths(start: Date, months: number): Date {
  const end = new Date(start)
  const day = end.getUTCDate()
  end.setUTCDate(1)
  end.setUTCMonth(end.getUTCMonth() + months)
  const last = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate()
  end.setUTCDate(Math.min(day, last))
  return end
}

/** Whole days from `start` to the same day `months` later: what Stripe's checkout is given. */
export const trialDays = (start: Date, months: number) =>
  Math.round((addMonths(start, months).getTime() - start.getTime()) / DAY)
