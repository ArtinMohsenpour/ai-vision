// @vitest-environment node
import { sql } from '@payloadcms/db-postgres'
import { createHmac, randomUUID } from 'node:crypto'
import { Secret, TOTP } from 'otpauth'
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import type { User } from '@/payload-types'

let payload: Payload
let admin: User
let colleague: User
const stamp = randomUUID().slice(0, 8)
const password = `Admin login password ${stamp}`

type Answer = {
  token?: string
  user?: { email: string }
  factor?: string
  errors?: { message: string }[]
  setup?: { key: string; qr: string; recoveryCodes: string[]; setup: string }
}

async function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  const response = await handleEndpoints({
    config,
    request: new Request(`http://localhost:3000/api${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    }),
  })
  const json = (await response.json().catch(() => ({}))) as Answer
  return { status: response.status, cookie: response.headers.get('set-cookie'), json }
}

const login = (extra: Record<string, unknown> = {}, email = admin.email) =>
  post('/users/login', { email, password, ...extra })

/** The app's code now, or `steps` × 30 seconds away. */
const codeFor = (key: string, steps = 0) =>
  new TOTP({ secret: Secret.fromBase32(key), digits: 6, period: 30 }).generate({
    timestamp: Date.now() + steps * 30_000,
  })

const wrongCode = (key: string) => {
  const valid = [-2, -1, 0, 1, 2].map((step) => codeFor(key, step))
  return ['000000', '111111', '222222', '333333', '444444', '555555'].find(
    (code) => !valid.includes(code),
  )!
}

const signedIn = async (token?: string) =>
  (await payload.auth({ headers: new Headers({ Authorization: `JWT ${token}` }) })).user

const sessions = async (id: number) =>
  (await payload.db.drizzle.execute(sql`SELECT id FROM users_sessions WHERE _parent_id = ${id}`))
    .rows.length

async function forget(...keys: string[]) {
  for (const key of keys) {
    const bucket = createHmac('sha256', payload.secret).update(key).digest('hex')
    await payload.db.drizzle.execute(
      sql`DELETE FROM rheino_auth.rate_limits WHERE bucket = ${bucket}`,
    )
  }
}

/** Sets the account up and returns its key and recovery codes. Uses the code of the step before. */
async function enroll(email = admin.email) {
  const { json } = await login({}, email)
  const setup = json.setup!
  const answer = await login({ setup: setup.setup, code: codeFor(setup.key, -1) }, email)
  expect(answer.status).toBe(200)
  return { ...setup, token: answer.json.token! }
}

describe('admin login with a second factor', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const create = (label: string) =>
      payload.create({
        collection: 'users',
        data: {
          email: `admin-login-${label}-${stamp}@example.test`,
          password,
          firstName: 'Test',
          lastName: label,
        },
      })
    admin = await create('owner')
    colleague = await create('colleague')
  })

  beforeEach(async () => {
    vi.stubEnv('NODE_ENV', 'production')
    await payload.db.drizzle.execute(
      sql`DELETE FROM rheino_auth.admin_mfa WHERE user_id IN (${admin.id}, ${colleague.id})`,
    )
    await forget(
      'auth-limit:admin-login:all',
      'auth-limit:reset-password:all',
      `admin-second-factor:${admin.id}`,
      `admin-second-factor:${colleague.id}`,
    )
  })

  afterEach(() => vi.unstubAllEnvs())

  afterAll(async () => {
    vi.unstubAllEnvs()
    await payload.delete({
      collection: 'users',
      where: { email: { like: `-${stamp}@example.test` } },
    })
  })

  it('never signs in with the password alone in production', async () => {
    const before = await sessions(admin.id)
    const answer = await login()
    expect(answer.status).toBe(401)
    expect(answer.cookie).toBeNull()
    expect(answer.json.token).toBeUndefined()
    expect(answer.json.factor).toBe('setupRequired')
    expect(answer.json.setup?.recoveryCodes).toHaveLength(8)
    expect(await sessions(admin.id)).toBe(before)
    // The same rule for every other way into Payload's login.
    await expect(
      payload.login({ collection: 'users', data: { email: admin.email, password } }),
    ).rejects.toThrow('Set up two-factor login')
  })

  it('offers the setup only after the right password', async () => {
    const answer = await post('/users/login', { email: admin.email, password: 'wrong password 123' })
    expect(answer.status).toBe(401)
    expect(answer.json.setup).toBeUndefined()
    expect(answer.json.factor).toBeUndefined()
    const unknown = await post('/users/login', {
      email: `nobody-${stamp}@example.test`,
      password: 'wrong password 123',
    })
    expect(unknown.json).toEqual(answer.json)
  })

  it('signs in with a working code, then asks for a new code every time', async () => {
    const { key, token } = await enroll()
    expect((await signedIn(token))?.id).toBe(admin.id)
    expect((await login()).json.factor).toBe('codeRequired')
    const code = codeFor(key)
    const second = await login({ code })
    expect(second.status).toBe(200)
    expect(second.cookie).toMatch(/HttpOnly/i)
    // The same code a second time.
    const replay = await login({ code })
    expect(replay.json.factor).toBe('invalidCode')
    expect(replay.cookie).toBeNull()
  })

  it('accepts a setup only for its own account, unchanged, in time and with a right code', async () => {
    const { json } = await login()
    const setup = json.setup!
    expect((await login({ setup: setup.setup, code: wrongCode(setup.key) })).json.factor).toBe(
      'invalidCode',
    )
    expect((await login({ setup: setup.setup })).json.factor).toBe('invalidCode')
    const code = codeFor(setup.key)
    const other = await login({ setup: setup.setup, code }, colleague.email)
    expect(other.json.factor).toBe('setupExpired')
    const changed = `${setup.setup.slice(0, -4)}AAAA`
    expect((await login({ setup: changed, code })).json.factor).toBe('setupExpired')
    vi.useFakeTimers({ now: Date.now() + 16 * 60_000, toFake: ['Date'] })
    try {
      const late = await login({ setup: setup.setup, code: codeFor(setup.key) })
      expect(late.json.factor).toBe('setupExpired')
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps the first authenticator when someone else starts another setup', async () => {
    const { json } = await login()
    const { key } = await enroll()
    const second = await login({ setup: json.setup!.setup, code: codeFor(json.setup!.key) })
    expect(second.status).toBe(401)
    expect((await login({ code: codeFor(key) })).status).toBe(200)
  })

  it('takes each recovery code once', async () => {
    const { recoveryCodes } = await enroll()
    expect((await login({ code: recoveryCodes[0] })).status).toBe(200)
    expect((await login({ code: recoveryCodes[0] })).json.factor).toBe('invalidCode')
    expect((await login({ code: recoveryCodes[1].toUpperCase() })).status).toBe(200)
  })

  it('pauses after five wrong codes, also for the right one', async () => {
    const { key } = await enroll()
    for (let attempt = 0; attempt < 5; attempt++)
      expect((await login({ code: wrongCode(key) })).json.factor).toBe('invalidCode')
    const right = await login({ code: codeFor(key) })
    expect(right.status).toBe(429)
    expect(right.json.factor).toBe('rateLimited')
  })

  it('lets two simultaneous logins use one code only once', async () => {
    const { key } = await enroll()
    const code = codeFor(key)
    const answers = await Promise.all([login({ code }), login({ code })])
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 401])
  })

  it('does not let a password reset by email skip the second factor', async () => {
    const { key, token: session } = await enroll()
    const token = (await payload.forgotPassword({
      collection: 'users',
      data: { email: admin.email },
      disableEmail: true,
    })) as string
    const changed = `Another admin password ${stamp}`
    const reset = await post('/users/reset-password', { token, password: changed })
    expect(reset.status).toBe(200)
    expect(reset.cookie).toBeNull()
    expect(reset.json.token).toBeUndefined()
    expect(await sessions(admin.id)).toBe(0)
    expect(await signedIn(session)).toBeNull()
    // The link works once, the new password alone is not enough.
    expect((await post('/users/reset-password', { token, password })).status).toBe(403)
    const alone = await post('/users/login', { email: admin.email, password: changed })
    expect(alone.json.factor).toBe('codeRequired')
    const full = await post('/users/login', {
      email: admin.email,
      password: changed,
      code: codeFor(key),
    })
    expect(full.status).toBe(200)
    await payload.update({ collection: 'users', id: admin.id, data: { password } })
  })

  it('changes the password from the form data the admin reset page sends', async () => {
    const token = (await payload.forgotPassword({
      collection: 'users',
      data: { email: admin.email },
      disableEmail: true,
    })) as string
    const changed = `Password from the form ${stamp}`
    // Payload's form component posts multipart data with the fields as JSON in `_payload`.
    const body = new FormData()
    body.set('_payload', JSON.stringify({ token, password: changed, 'confirm-password': changed }))
    const response = await handleEndpoints({
      config,
      request: new Request('http://localhost:3000/api/users/reset-password', { method: 'POST', body }),
    })
    expect(response.status).toBe(200)
    expect(response.headers.get('set-cookie')).toBeNull()
    const signIn = await post('/users/login', { email: admin.email, password: changed })
    expect(signIn.json.factor).toBe('setupRequired')
    await payload.update({ collection: 'users', id: admin.id, data: { password } })
  })

  it('refuses short and well-known admin passwords everywhere', async () => {
    for (const weak of ['abc', 'Short1!', 'passwordpassword', 'a'.repeat(20)]) {
      await expect(
        payload.update({ collection: 'users', id: colleague.id, data: { password: weak } }),
      ).rejects.toThrow()
      const token = (await payload.forgotPassword({
        collection: 'users',
        data: { email: colleague.email },
        disableEmail: true,
      })) as string
      expect((await post('/users/reset-password', { token, password: weak })).status).toBe(400)
    }
    await expect(login({}, colleague.email)).resolves.toMatchObject({
      json: { factor: 'setupRequired' },
    })
  })

  it('resets an authenticator only with the acting admin’s own code', async () => {
    const own = await enroll()
    const theirs = await enroll(colleague.email)
    const path = `/users/${colleague.id}/reset-second-factor`
    const headers = {
      Authorization: `JWT ${own.token}`,
      Origin: new URL(process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000').origin,
    }
    vi.stubEnv('NODE_ENV', 'test')
    expect((await post(path, { code: codeFor(own.key) })).status).toBe(403)
    expect(
      (await post(path, { code: codeFor(own.key) }, { ...headers, Origin: 'https://evil.example' }))
        .status,
    ).toBe(403)
    expect((await post(path, {}, headers)).json.factor).toBe('codeRequired')
    expect((await post(path, { code: wrongCode(own.key) }, headers)).json.factor).toBe('invalidCode')
    expect(await signedIn(theirs.token)).not.toBeNull()
    expect((await post(path, { code: codeFor(own.key) }, headers)).status).toBe(200)
    expect(await signedIn(theirs.token)).toBeNull()
    vi.stubEnv('NODE_ENV', 'production')
    expect((await login({}, colleague.email)).json.factor).toBe('setupRequired')
    expect((await login({}, admin.email)).json.factor).toBe('codeRequired')
  })

  it('stores neither the key nor the recovery codes readably', async () => {
    const { key, recoveryCodes } = await enroll()
    const { rows } = await payload.db.drizzle.execute(
      sql`SELECT row_to_json(m)::text AS row FROM rheino_auth.admin_mfa m WHERE user_id = ${admin.id}`,
    )
    const row = String((rows[0] as { row: string }).row)
    expect(row).not.toContain(key)
    for (const code of recoveryCodes) expect(row).not.toContain(code.replaceAll('-', ''))
  })

  it('locks the account after five wrong passwords without saying so', async () => {
    const wrong = () =>
      post('/users/login', { email: colleague.email, password: 'wrong password 123' })
    const first = await wrong()
    for (let attempt = 0; attempt < 5; attempt++) await wrong()
    const locked = await login({}, colleague.email)
    expect(locked.status).toBe(401)
    expect(locked.json).toEqual(first.json)
    await payload.unlock({ collection: 'users', data: { email: colleague.email } as never, overrideAccess: true })
    expect((await login({}, colleague.email)).json.factor).toBe('setupRequired')
  })

  it('signs in without a second factor only outside production, and only before the setup', async () => {
    vi.stubEnv('NODE_ENV', 'test')
    expect((await login()).status).toBe(200)
    vi.stubEnv('NODE_ENV', 'production')
    await enroll()
    vi.stubEnv('NODE_ENV', 'test')
    expect((await login()).json.factor).toBe('codeRequired')
  })
})
