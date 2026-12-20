import { describe, expect, it } from 'vitest'

import { maintenanceCancellation } from '@/lib/shop/maintenance-calendar'

describe('maintenance notice period', () => {
  it('skips December when cancellation arrives before the Berlin cutoff', () => {
    const renewal = new Date('2026-12-01T00:00:00Z')
    const result = maintenanceCancellation(renewal, new Date('2026-11-16T22:59:59Z'))
    expect(result.cutoff.toISOString()).toBe('2026-11-17T00:00:00.000Z')
    expect(result.ends).toEqual(renewal)
  })

  it('schedules the following calendar month once the cutoff has passed', () => {
    const renewal = new Date('2026-12-01T00:00:00Z')
    const result = maintenanceCancellation(renewal, new Date('2026-11-16T23:00:01Z'))
    expect(result.ends.toISOString()).toBe('2027-01-01T00:00:00.000Z')
  })

  it('uses the Berlin calendar date during daylight saving time', () => {
    const renewal = new Date('2026-09-01T00:00:00Z')
    const result = maintenanceCancellation(renewal, new Date('2026-08-17T22:00:01Z'))
    expect(result.cutoff.toISOString()).toBe('2026-08-18T00:00:00.000Z')
    expect(result.ends.toISOString()).toBe('2026-10-01T00:00:00.000Z')
  })
})
