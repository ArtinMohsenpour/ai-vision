import { AuthenticationError, LockedAuth, type Endpoint, type PayloadRequest } from 'payload'
import { generatePayloadCookie } from 'payload/shared'

import { isAdmin } from '@/access'
import {
  endAdminSessions,
  isAdminFactorError,
  newAdminSetup,
  resetAdminFactor,
  type AdminFactorInput,
} from '@/lib/admin-auth/second-factor'
import { allowAuthRequest } from '@/lib/customer-auth/rate-limit'
import { sameOriginRequest } from '@/lib/customer-auth/request'
import { authTransaction } from '@/lib/customer-auth/transaction'
import { readBody } from '@/lib/http/bearer'
import { noteSecurityEvent } from '@/lib/security-log'

const MAX_BODY_BYTES = 16_000
const noStore = { 'Cache-Control': 'private, no-store' }

/** The shape of Payload's own errors, plus what the login page needs for its next step. */
const problem = (status: number, message: string, extra: Record<string, unknown> = {}) =>
  Response.json({ errors: [{ message }], ...extra }, { status, headers: noStore })

async function jsonBody(req: PayloadRequest): Promise<Record<string, unknown> | null> {
  const text = await readBody(req, MAX_BODY_BYTES)
  if (!text) return null
  try {
    const value: unknown = JSON.parse(text)
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** Payload's own reset page posts form data, with the fields as JSON in `_payload`. */
async function formBody(req: PayloadRequest): Promise<Record<string, unknown> | null> {
  const type = req.headers.get('content-type') ?? ''
  if (!type.startsWith('multipart/form-data')) return jsonBody(req)
  const body = await readBody(req, MAX_BODY_BYTES)
  if (!body) return null
  try {
    const form = await new Response(body, { headers: { 'Content-Type': type } }).formData()
    const value: unknown = JSON.parse(text(form.get('_payload')))
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
  } catch {
    return null
  }
}

const text = (value: unknown) => (typeof value === 'string' ? value : '')

/**
 * POST /api/users/login instead of Payload's: limited per visitor, and with the second factor.
 * The rule itself is the `beforeLogin` hook; this handler only passes the code on and answers
 * with the setup when the account has no authenticator yet.
 */
export const adminLoginEndpoint: Endpoint = {
  path: '/login',
  method: 'post',
  handler: async (req) => {
    const body = await jsonBody(req)
    const email = text(body?.email).trim().toLowerCase()
    const password = text(body?.password)
    if (!body || !email || !password || email.length > 254 || password.length > 1024)
      return problem(400, 'Enter your email and password.')
    if (!(await allowAuthRequest(req.payload, 'admin-login', req.headers)))
      return problem(429, 'Too many attempts. Try again in a few minutes.')

    const factor: AdminFactorInput = { code: body.code, setup: body.setup }
    try {
      const { exp, token, user } = await req.payload.login({
        collection: 'users',
        data: { email, password },
        context: { adminFactor: factor },
        overrideAccess: false,
        depth: 0,
      })
      const account = `admin ${user!.id}`
      await noteSecurityEvent(req.payload, 'admin-login', { account, headers: req.headers })
      if (factor.setup)
        await noteSecurityEvent(req.payload, 'admin-factor-on', { account, headers: req.headers })
      const cookie = generatePayloadCookie({
        collectionAuthConfig: req.payload.collections.users.config.auth,
        cookiePrefix: req.payload.config.cookiePrefix,
        token: token!,
      }) as string
      return Response.json(
        { message: 'Signed in.', exp, token, user },
        { headers: { ...noStore, 'Set-Cookie': cookie } },
      )
    } catch (error) {
      if (isAdminFactorError(error)) {
        const { message, status, problem: factorProblem, adminId } = error
        if (factorProblem === 'invalidCode' || factorProblem === 'rateLimited')
          await noteSecurityEvent(
            req.payload,
            factorProblem === 'rateLimited' ? 'admin-codes-paused' : 'admin-login-failed',
            { account: `admin ${adminId}`, detail: 'Authenticator code', headers: req.headers },
          )
        const needsSetup = factorProblem === 'setupRequired' || factorProblem === 'setupExpired'
        return problem(status, message, {
          factor: factorProblem,
          ...(needsSetup
            ? { setup: await newAdminSetup(req.payload, { id: adminId, email }) }
            : {}),
        })
      }
      // One answer for an unknown address, a wrong password and a locked account.
      if (error instanceof AuthenticationError || error instanceof LockedAuth) {
        await noteSecurityEvent(
          req.payload,
          error instanceof LockedAuth ? 'admin-locked' : 'admin-login-failed',
          { detail: 'Password', headers: req.headers },
        )
        return problem(401, 'The email or password is wrong, or the account is locked for a while.')
      }
      req.payload.logger.error({ err: error }, 'Admin login failed')
      return problem(500, 'Signing in is not possible right now. Try again.')
    }
  },
}

/**
 * POST /api/users/reset-password instead of Payload's, which signs in right away: that would skip
 * the second factor. The new password is saved, every session ends, and the admin signs in again.
 */
export const adminResetPasswordEndpoint: Endpoint = {
  path: '/reset-password',
  method: 'post',
  handler: async (req) => {
    const body = await formBody(req)
    const token = text(body?.token)
    const password = text(body?.password)
    if (!/^[a-f0-9]{40}$/.test(token) || !password || password.length > 1024)
      return problem(400, 'This link is invalid or has expired. Request a new one.')
    if (!(await allowAuthRequest(req.payload, 'reset-password', req.headers)))
      return problem(429, 'Too many attempts. Try again in a few minutes.')
    try {
      await authTransaction(req.payload, async (transaction, db) => {
        transaction.context.adminRecoveryOnly = true
        const { user } = await req.payload.resetPassword({
          collection: 'users',
          data: { token, password },
          overrideAccess: false,
          req: transaction,
        })
        const id = Number((user as { id: number }).id)
        await endAdminSessions(db, id)
        await noteSecurityEvent(req.payload, 'admin-password-changed', {
          account: `admin ${id}`,
          detail: 'Reset by email',
          headers: req.headers,
        })
      })
      return Response.json(
        { message: 'Your password was changed. Sign in with it.' },
        { headers: noStore },
      )
    } catch (error) {
      const known = error as {
        status?: number
        name?: string
        data?: { errors?: { message?: string }[] }
      }
      if (known.status === 403)
        return problem(403, 'This link is invalid or has expired. Request a new one.')
      if (known.name === 'ValidationError')
        return problem(400, known.data?.errors?.[0]?.message ?? 'Choose another password.')
      req.payload.logger.error({ err: error }, 'Admin password reset failed')
      return problem(500, 'The password could not be changed. Try again.')
    }
  },
}

/** POST /api/users/:id/reset-second-factor: see resetAdminFactor. */
export const adminResetFactorEndpoint: Endpoint = {
  path: '/:id/reset-second-factor',
  method: 'post',
  handler: async (req) => {
    const user = req.user
    if (!isAdmin({ req }) || !user || !sameOriginRequest(req.headers))
      return problem(403, 'Sign in to the CMS on its configured address.')
    const targetId = Number(req.routeParams?.id)
    if (!Number.isSafeInteger(targetId) || targetId < 1 || targetId > 2_147_483_647)
      return problem(404, 'Admin user not found.')
    const body = await jsonBody(req)
    try {
      await authTransaction(req.payload, (transaction) =>
        resetAdminFactor(transaction, {
          actingId: Number(user.id),
          targetId,
          code: text(body?.code).trim().slice(0, 64),
        }),
      )
      await noteSecurityEvent(req.payload, 'admin-factor-removed', {
        account: `admin ${targetId}`,
        detail: `by admin ${user.id}`,
        headers: req.headers,
      })
      return Response.json({ ok: true }, { headers: noStore })
    } catch (error) {
      if (isAdminFactorError(error))
        return problem(error.status, error.message, { factor: error.problem })
      req.payload.logger.error({ err: error }, 'Second factor could not be reset')
      return problem(500, 'Two-factor login could not be reset. Try again.')
    }
  },
}

/** Payload opens "create the first admin" to everybody while the database has no admin. */
export const closedFirstRegister: Endpoint = {
  path: '/first-register',
  method: 'post',
  handler: () => new Response(null, { status: 404 }),
}
