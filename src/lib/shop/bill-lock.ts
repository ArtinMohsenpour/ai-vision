import { sql } from '@payloadcms/db-postgres'
import type { PayloadRequest } from 'payload'

import { authDatabase } from '@/lib/customer-auth/transaction'

/** Serialize checkout with edits and deletion before reading the bill's payment history. */
export async function lockBill(req: PayloadRequest, id: number | string) {
  await authDatabase(req).execute(sql`SELECT id FROM bills WHERE id = ${id} FOR UPDATE`)
}
