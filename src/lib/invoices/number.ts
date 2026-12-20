import { sql } from '@payloadcms/db-postgres'
import type { PayloadRequest } from 'payload'

import { authDatabase } from '@/lib/customer-auth/transaction'

/*
 * Gapless invoice numbers. Each range (`RE-2026`, or `TEST-RE-2026` for test invoices) has one row
 * in `invoice_counters`. A number is taken inside the invoice's own transaction: the row stays
 * locked until it commits, and a rollback gives the number back.
 */

const TEST_PREFIX = 'TEST-'

/** `RE-2026`, or `TEST-RE-2026` while Stripe runs in test mode. */
export function invoiceRange(prefix: string, year: number, testMode: boolean): string {
  return `${testMode ? TEST_PREFIX : ''}${prefix}-${year}`
}

/** `RE-2026-0001`: at least four digits. */
export function formatInvoiceNumber(range: string, value: number): string {
  return `${range}-${String(value).padStart(4, '0')}`
}

/** The next number of a range; a new range starts at `start`. Needs a transaction on `req`. */
export async function nextInvoiceNumber(
  req: PayloadRequest,
  range: string,
  start: number,
): Promise<number> {
  const result = await authDatabase(req).execute(sql`
    INSERT INTO invoice_counters AS counters (range, last) VALUES (${range}, ${start})
    ON CONFLICT (range) DO UPDATE SET last = counters.last + 1
    RETURNING last
  `)
  const rows = (result as unknown as { rows: { last: number }[] }).rows
  return Number(rows[0].last)
}

/** True until the first real (not test) range exists: only that one starts at "First number". */
export async function isFirstRealRange(req: PayloadRequest): Promise<boolean> {
  const result = await authDatabase(req).execute(
    sql`SELECT 1 FROM invoice_counters WHERE range NOT LIKE ${`${TEST_PREFIX}%`} LIMIT 1`,
  )
  return (result as unknown as { rows: unknown[] }).rows.length === 0
}
