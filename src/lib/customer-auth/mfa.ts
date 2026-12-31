import { sql } from '@payloadcms/db-postgres'
import { AuthenticationError, type Payload, type PayloadRequest } from 'payload'

import {
  decryptFor,
  encryptFor,
  matchingRecoveryHash,
  matchingStep,
  newAuthenticator,
  newRecoveryCodes,
} from './totp'
import { authDatabase } from './transaction'

const setupMinutes = 10

class CustomerSecondFactorError extends Error {
  constructor(readonly code: 'secondFactorRequired' | 'invalidSecondFactor') {
    super(code)
    this.name = 'CustomerSecondFactorError'
  }
}

export function secondFactorError(error: unknown) {
  // Payload hooks and Next server actions can run with separate module instances.
  if (
    error &&
    typeof error === 'object' &&
    'name' in error &&
    error.name === 'CustomerSecondFactorError' &&
    'code' in error &&
    (error.code === 'secondFactorRequired' || error.code === 'invalidSecondFactor')
  ) {
    return error.code
  }
}

export async function customerMfaEnabled(payload: Payload, customerId: number) {
  const { rows } = await payload.db.drizzle.execute(sql`
    SELECT 1 FROM rheino_auth.customer_mfa WHERE customer_id = ${customerId} AND secret IS NOT NULL
  `)
  return rows.length > 0
}

/** Called inside Payload's login transaction before it signs a customer session. */
export async function verifyCustomerLogin(req: PayloadRequest, customerId: number) {
  const db = authDatabase(req)
  // Serialize factor use and security changes with updates to this customer.
  const { rows: customer } = await db.execute(sql`
    SELECT id FROM customers WHERE id = ${customerId}
      AND _verified IS TRUE AND suspended IS NOT TRUE FOR UPDATE
  `)
  if (!customer.length) throw new AuthenticationError(req.t)

  const { rows } = await db.execute<{
    credential_epoch: string | null
    secret: string | null
    last_step: string | number | null
    recovery_hashes: string[]
  }>(sql`
    SELECT credential_epoch, secret, last_step, recovery_hashes FROM rheino_auth.customer_mfa
    WHERE customer_id = ${customerId} FOR UPDATE
  `)
  const factor = rows[0]
  if ((req.context.customerCredentialEpoch ?? null) !== (factor?.credential_epoch ?? null))
    throw new AuthenticationError(req.t)
  if (!factor?.secret) return

  const input = req.context.customerFactor
  if (typeof input !== 'string' || !input)
    throw new CustomerSecondFactorError('secondFactorRequired')
  const code = input.trim()
  const step = matchingStep(decryptFor(req.payload.secret, String(customerId), factor.secret), code)
  if (step !== null && (factor.last_step === null || step > Number(factor.last_step))) {
    await db.execute(
      sql`UPDATE rheino_auth.customer_mfa SET last_step = ${step} WHERE customer_id = ${customerId}`,
    )
    return
  }

  const hash = matchingRecoveryHash(
    req.payload.secret,
    String(customerId),
    code,
    factor.recovery_hashes,
  )
  if (hash) {
    await db.execute(sql`
      UPDATE rheino_auth.customer_mfa
      SET recovery_hashes = array_remove(recovery_hashes, ${hash})
      WHERE customer_id = ${customerId}
    `)
    return
  }
  throw new CustomerSecondFactorError('invalidSecondFactor')
}

type AuthDb = ReturnType<typeof authDatabase>

export async function prepareAuthenticator(
  db: AuthDb,
  payload: Payload,
  customer: { id: number; email: string; sid: string },
) {
  const { key, qr } = await newAuthenticator(customer.email)
  const { rows } = await db.execute(sql`
    INSERT INTO rheino_auth.customer_mfa (customer_id, pending_secret, pending_session_id, pending_expires_at)
    VALUES (${customer.id}, ${encryptFor(payload.secret, String(customer.id), key)}, ${customer.sid},
      clock_timestamp() + ${setupMinutes} * interval '1 minute')
    ON CONFLICT (customer_id) DO UPDATE SET pending_secret = excluded.pending_secret,
      pending_session_id = excluded.pending_session_id, pending_expires_at = excluded.pending_expires_at
    WHERE customer_mfa.secret IS NULL
    RETURNING customer_id
  `)
  return rows.length ? { key, qr } : undefined
}

export async function activateAuthenticator(
  db: AuthDb,
  payload: Payload,
  customerId: number,
  sid: string,
  code: string,
) {
  const { rows } = await db.execute<{ pending_secret: string }>(sql`
    SELECT pending_secret FROM rheino_auth.customer_mfa
    WHERE customer_id = ${customerId} AND pending_session_id = ${sid} AND secret IS NULL
      AND pending_expires_at > clock_timestamp()
    FOR UPDATE
  `)
  const pending = rows[0]?.pending_secret
  if (!pending) return { message: 'setupExpired' } as const
  const step = matchingStep(decryptFor(payload.secret, String(customerId), pending), code)
  if (step === null) return { message: 'invalidSecondFactor' } as const

  const recovery = newRecoveryCodes(payload.secret, String(customerId))
  const hashes = recovery.hashes.map((hash) => sql`${hash}`)
  await db.execute(sql`
    UPDATE rheino_auth.customer_mfa
    SET secret = pending_secret, last_step = ${step}, recovery_hashes = ARRAY[${sql.join(hashes, sql`, `)}]::text[],
      pending_secret = NULL, pending_session_id = NULL, pending_expires_at = NULL
    WHERE customer_id = ${customerId}
  `)
  return { recoveryCodes: recovery.codes }
}
