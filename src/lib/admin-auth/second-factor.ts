import { sql } from '@payloadcms/db-postgres'
import { APIError, type Payload, type PayloadRequest } from 'payload'

import { clearRateLimit, takeRateLimit } from '@/lib/customer-auth/rate-limit'
import {
  decryptFor,
  encryptFor,
  matchingRecoveryHash,
  matchingStep,
  newAuthenticator,
  newRecoveryCodes,
} from '@/lib/customer-auth/totp'
import { authDatabase } from '@/lib/customer-auth/transaction'

/*
 * Two-factor login for /admin (docs/security.md). The check runs in the `users` beforeLogin hook,
 * inside Payload's login transaction, so no code path can create an admin session without it.
 * In production every admin needs an authenticator app: an account without one gets the setup as
 * the answer to a correct password, and its first session only with a working code.
 */

const SETUP_MINUTES = 15
/** Wrong codes per account before a pause. A correct code clears the count. */
const MAX_CODES = 5
const CODE_WINDOW_SECONDS = 15 * 60

const owner = (adminId: number) => `admin:${adminId}`
const limitKey = (adminId: number) => `admin-second-factor:${adminId}`

export type AdminFactorProblem =
  'codeRequired' | 'invalidCode' | 'setupRequired' | 'setupExpired' | 'rateLimited'

const messages: Record<AdminFactorProblem, string> = {
  codeRequired: 'Enter the code from your authenticator app.',
  invalidCode: 'This code is wrong or was already used. Enter the current code.',
  setupRequired: 'Set up two-factor login to continue.',
  setupExpired: 'The setup took too long. Scan the new code.',
  rateLimited: 'Too many wrong codes. Try again in 15 minutes.',
}

/** Has no secret in it, because Payload logs errors and may send them to the browser. */
export class AdminFactorError extends APIError {
  constructor(
    readonly problem: AdminFactorProblem,
    readonly adminId: number,
  ) {
    super(messages[problem], problem === 'rateLimited' ? 429 : 401, undefined, true)
    this.name = 'AdminFactorError'
  }
}

/** Payload hooks and Next routes can run with separate module instances, so compare names. */
export const isAdminFactorError = (error: unknown): error is AdminFactorError =>
  error instanceof Error && error.name === 'AdminFactorError'

/** Local development and tests may sign in with the password alone until 2FA is set up. */
export const adminFactorRequired = () => process.env.NODE_ENV === 'production'

export type AdminFactorInput = { code?: unknown; setup?: unknown }

export type AdminSetup = {
  key: string
  qr: string
  recoveryCodes: string[]
  /** Sent back with the first code. Encrypted, bound to the account and valid for 15 minutes. */
  setup: string
}

/** Nothing is stored until a first code proves that the authenticator works. */
export async function newAdminSetup(
  payload: Payload,
  admin: { id: number; email: string },
): Promise<AdminSetup> {
  const { key, qr } = await newAuthenticator(admin.email, 'Rheino CMS')
  const recovery = newRecoveryCodes(payload.secret, owner(admin.id))
  const setup = encryptFor(
    payload.secret,
    `${owner(admin.id)}:setup`,
    JSON.stringify({
      key,
      hashes: recovery.hashes,
      expires: Date.now() + SETUP_MINUTES * 60_000,
    }),
  )
  return { key, qr, recoveryCodes: recovery.codes, setup }
}

function openSetup(payload: Payload, adminId: number, value: unknown) {
  if (typeof value !== 'string' || !value || value.length > 4000) return null
  try {
    const data = JSON.parse(decryptFor(payload.secret, `${owner(adminId)}:setup`, value)) as {
      key: string
      hashes: string[]
      expires: number
    }
    return data.expires > Date.now() ? data : null
  } catch {
    return null
  }
}

type Database = Pick<ReturnType<typeof authDatabase>, 'execute'>
type StoredFactor = { secret: string; last_step: string | number; recovery_hashes: string[] }

async function storedFactor(db: Database, adminId: number, lock = false) {
  const { rows } = await db.execute<StoredFactor>(sql`
    SELECT secret, last_step, recovery_hashes FROM rheino_auth.admin_mfa
    WHERE user_id = ${adminId} ${lock ? sql`FOR UPDATE` : sql``}
  `)
  return rows[0]
}

export async function adminFactorEnabled(payload: Payload, adminId: number) {
  return Boolean(await storedFactor(payload.db.drizzle, adminId))
}

async function countAttempt(payload: Payload, adminId: number) {
  if (!(await takeRateLimit(payload, limitKey(adminId), MAX_CODES, CODE_WINDOW_SECONDS)))
    throw new AdminFactorError('rateLimited', adminId)
}

/** Uses up a current code or a recovery code of an account that has two-factor login. */
async function consumeCode(req: PayloadRequest, adminId: number, factor: StoredFactor, code: string) {
  const db = authDatabase(req)
  const { payload } = req
  // Counted outside the transaction, so a failed login keeps the count.
  await countAttempt(payload, adminId)
  const step = matchingStep(decryptFor(payload.secret, owner(adminId), factor.secret), code)
  if (step !== null && step > Number(factor.last_step)) {
    await db.execute(
      sql`UPDATE rheino_auth.admin_mfa SET last_step = ${step} WHERE user_id = ${adminId}`,
    )
  } else {
    const hash = matchingRecoveryHash(payload.secret, owner(adminId), code, factor.recovery_hashes)
    if (!hash) throw new AdminFactorError('invalidCode', adminId)
    await db.execute(sql`
      UPDATE rheino_auth.admin_mfa SET recovery_hashes = array_remove(recovery_hashes, ${hash})
      WHERE user_id = ${adminId}
    `)
  }
  await clearRateLimit(payload, limitKey(adminId))
}

/** Called inside Payload's login transaction, before it signs an admin session. */
export async function verifyAdminLogin(
  req: PayloadRequest,
  adminId: number,
  input: AdminFactorInput,
) {
  const db = authDatabase(req)
  // One login at a time per account, so two requests can't use the same code.
  await db.execute(sql`SELECT id FROM users WHERE id = ${adminId} FOR UPDATE`)
  const factor = await storedFactor(db, adminId, true)
  const code = typeof input.code === 'string' ? input.code.trim().slice(0, 64) : ''

  if (factor) {
    if (!code) throw new AdminFactorError('codeRequired', adminId)
    await consumeCode(req, adminId, factor, code)
    return
  }

  if (!input.setup) {
    if (adminFactorRequired()) throw new AdminFactorError('setupRequired', adminId)
    return
  }
  const setup = openSetup(req.payload, adminId, input.setup)
  if (!setup) throw new AdminFactorError('setupExpired', adminId)
  await countAttempt(req.payload, adminId)
  const step = matchingStep(setup.key, code)
  if (step === null) throw new AdminFactorError('invalidCode', adminId)
  const hashes = setup.hashes.map((hash) => sql`${hash}`)
  await db.execute(sql`
    INSERT INTO rheino_auth.admin_mfa (user_id, secret, last_step, recovery_hashes)
    VALUES (${adminId}, ${encryptFor(req.payload.secret, owner(adminId), setup.key)}, ${step},
      ARRAY[${sql.join(hashes, sql`, `)}]::text[])
  `)
  await clearRateLimit(req.payload, limitKey(adminId))
}

/**
 * Removes an account's authenticator (new phone, or a colleague who lost theirs) and ends its
 * other sessions. The acting admin confirms with their own code, so an unattended or stolen
 * session can't do it. `req` must carry an open transaction.
 */
export async function resetAdminFactor(
  req: PayloadRequest,
  { actingId, targetId, code }: { actingId: number; targetId: number; code: string },
) {
  const db = authDatabase(req)
  const own = await storedFactor(db, actingId, true)
  if (own) {
    if (!code) throw new AdminFactorError('codeRequired', actingId)
    await consumeCode(req, actingId, own, code)
  } else if (adminFactorRequired()) throw new AdminFactorError('codeRequired', actingId)
  await removeAdminFactor(db, targetId)
}

/** Also used by scripts/admin-account.ts on the server, for the last admin without a phone. */
export async function removeAdminFactor(db: Database, adminId: number) {
  await db.execute(sql`DELETE FROM rheino_auth.admin_mfa WHERE user_id = ${adminId}`)
  await endAdminSessions(db, adminId)
}

export async function endAdminSessions(db: Database, adminId: number) {
  await db.execute(sql`DELETE FROM users_sessions WHERE _parent_id = ${adminId}`)
}
