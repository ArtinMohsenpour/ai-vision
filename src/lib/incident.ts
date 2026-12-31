import { sql } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'

import { authTransaction } from '@/lib/customer-auth/transaction'

/* Emergency steps for scripts/incident.ts (docs/incident-response.md). */

/** Ends every customer and admin session at once. Everybody signs in again. */
export async function signEverybodyOut(payload: Payload) {
  return authTransaction(payload, async (_, db) => {
    await db.execute(sql`DELETE FROM rheino_auth.customer_session_grants`)
    const customers = await db.execute(sql`DELETE FROM customers_sessions`)
    const admins = await db.execute(sql`DELETE FROM users_sessions`)
    return { customers: customers.rowCount ?? 0, admins: admins.rowCount ?? 0 }
  })
}

/**
 * Removes authenticators: of one customer who lost phone and recovery codes, or of everybody after
 * PAYLOAD_SECRET was changed (the stored keys can't be read any more). Ends the sessions, too.
 */
export async function removeSecondFactors(payload: Payload, customerId?: number) {
  return authTransaction(payload, async (_, db) => {
    const only = customerId === undefined ? sql`` : sql`AND customer_id = ${customerId}`
    // The row stays: its credential epoch also protects against logins that are just running.
    const customers = await db.execute(sql`
      UPDATE rheino_auth.customer_mfa
      SET secret = NULL, last_step = NULL, recovery_hashes = '{}', pending_secret = NULL,
        pending_session_id = NULL, pending_expires_at = NULL, credential_epoch = gen_random_uuid()
      WHERE secret IS NOT NULL ${only}
    `)
    const admins =
      customerId === undefined ? await db.execute(sql`DELETE FROM rheino_auth.admin_mfa`) : null
    if (customerId !== undefined) {
      await db.execute(
        sql`DELETE FROM rheino_auth.customer_session_grants WHERE customer_id = ${customerId}`,
      )
      await db.execute(sql`DELETE FROM customers_sessions WHERE _parent_id = ${customerId}`)
    }
    return { customers: customers.rowCount ?? 0, admins: admins?.rowCount ?? 0 }
  })
}
