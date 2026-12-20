const berlin = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Berlin',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** Stripe renews at 00:00 UTC on the first. The cutoff is a Berlin calendar date. */
export function maintenanceCancellation(renewal: Date, now: Date) {
  const cutoff = new Date(Date.UTC(renewal.getUTCFullYear(), renewal.getUTCMonth(), 1 - 14))
  const cutoffDay = cutoff.toISOString().slice(0, 10)
  const onTime = berlin.format(now) < cutoffDay
  const ends = onTime
    ? renewal
    : new Date(Date.UTC(renewal.getUTCFullYear(), renewal.getUTCMonth() + 1, 1))
  return { cutoff, ends }
}
