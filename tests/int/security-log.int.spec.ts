// @vitest-environment node
import { createHmac, randomUUID } from 'node:crypto'
import { sql } from '@payloadcms/db-postgres'
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import { requestEnquiryDraft } from '@/lib/enquiry-assistant/request'
import {
  deleteOldSecurityEvents,
  noteFailedCustomerLogin,
  noteSecurityEvent,
} from '@/lib/security-log'
import { switchedOn } from '@/lib/switches'
import type { ShopSetting } from '@/payload-types'

let payload: Payload
let previous: ShopSetting
let sent: { to?: unknown; subject?: unknown; text?: unknown }[]
const stamp = randomUUID().slice(0, 8)
const owner = `security-owner-${stamp}@example.test`
const password = `Security log password ${stamp}`
const account = (name: string) => `test ${stamp} ${name}`

const events = async (where: Record<string, unknown> = {}) =>
  (
    await payload.find({
      collection: 'security-events',
      where: { and: [{ createdAt: { greater_than: started } }, where as never] },
      sort: 'id',
      pagination: false,
    })
  ).docs
let started = ''

async function forget(...keys: string[]) {
  for (const key of keys) {
    const bucket = createHmac('sha256', payload.secret).update(key).digest('hex')
    await payload.db.drizzle.execute(
      sql`DELETE FROM rheino_auth.rate_limits WHERE bucket = ${bucket}`,
    )
  }
}

describe('security log', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    previous = await payload.findGlobal({ slug: 'shop-settings' })
    await payload.updateGlobal({ slug: 'shop-settings', data: { orderNotificationEmail: owner } })
  })
  beforeEach(() => {
    started = new Date(Date.now() - 1).toISOString()
    sent = []
    vi.spyOn(payload, 'sendEmail').mockImplementation(async (message) => {
      sent.push(message)
    })
    vi.stubEnv('CUSTOMER_AUTH_IP_HEADER', 'x-test-ip')
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
  })
  afterAll(async () => {
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: { orderNotificationEmail: previous.orderNotificationEmail ?? null },
    })
    await payload.updateGlobal({
      slug: 'site-switches',
      data: { aiChat: true, aiDrafts: true, signUp: true },
    })
    await payload.delete({
      collection: 'security-events',
      where: { or: [{ account: { like: stamp } }, { detail: { like: stamp } }] },
    })
    await payload.delete({
      collection: 'users',
      where: { email: { like: `-${stamp}@example.test` } },
    })
  })

  it('records who did what, with the network part of the address only', async () => {
    await noteSecurityEvent(payload, 'invoice-downloaded', {
      account: account('a'),
      detail: 'RE-1',
      headers: new Headers({ 'x-test-ip': '203.0.113.77' }),
    })
    expect(await events({ account: { equals: account('a') } })).toMatchObject([
      { event: 'invoice-downloaded', detail: 'RE-1', visitor: '203.0.113.0' },
    ])
    expect(sent).toEqual([])
  })

  it('emails the owner once an hour for the same event and account', async () => {
    for (let i = 0; i < 3; i++)
      await noteSecurityEvent(payload, 'admin-locked', { account: account('locked') })
    await noteSecurityEvent(payload, 'admin-locked', { account: account('other') })
    expect(await events({ account: { like: stamp } })).toHaveLength(4)
    expect(sent.map(({ to }) => to)).toEqual([owner, owner])
    expect(String(sent[0].text)).toContain(account('locked'))
  })

  it('never fails the action it belongs to', async () => {
    vi.spyOn(payload, 'create').mockRejectedValueOnce(new Error('database is full'))
    vi.spyOn(payload.logger, 'error').mockImplementation(() => undefined)
    await expect(
      noteSecurityEvent(payload, 'admin-login', { account: account('x') }),
    ).resolves.toBeUndefined()
  })

  it('reports many failed logins, whatever the accounts, and stops filling the table', async () => {
    await forget(
      'security:failed-logins',
      'security-alert:many-failed-logins:',
      'security-log:customer-login-failed',
    )
    for (let i = 0; i < 55; i++) await noteFailedCustomerLogin(payload, new Headers())
    expect(sent.map(({ subject }) => subject)).toEqual([
      'Rheino – Security: More than 50 failed customer logins in an hour',
    ])
    await payload.delete({
      collection: 'security-events',
      where: {
        and: [
          { createdAt: { greater_than: started } },
          { event: { in: ['customer-login-failed', 'many-failed-logins'] } },
        ],
      },
    })
    await forget('security:failed-logins')
  })

  it('deletes entries after 90 days', async () => {
    for (const days of [89, 91]) {
      await noteSecurityEvent(payload, 'customer-factor-on', { account: account(`${days} days`) })
      await payload.db.drizzle.execute(sql`
        UPDATE security_events SET created_at = now() - ${days} * interval '1 day'
        WHERE account = ${account(`${days} days`)}
      `)
    }
    await deleteOldSecurityEvents(payload)
    const { docs } = await payload.find({
      collection: 'security-events',
      where: { account: { like: `${stamp} ` } },
      pagination: false,
    })
    const left = docs.map((doc) => doc.account)
    expect(left).toContain(account('89 days'))
    expect(left).not.toContain(account('91 days'))
  })

  it('records new, changed and deleted admins and their logins, without secrets', async () => {
    const email = `security-admin-${stamp}@example.test`
    const admin = await payload.create({
      collection: 'users',
      data: { email, password, firstName: 'Test', lastName: 'Admin' },
    })
    const post = (body: unknown) =>
      handleEndpoints({
        config,
        request: new Request('http://localhost:3000/api/users/login', {
          method: 'POST',
          headers: { 'x-test-ip': `198.51.100.${Date.now() % 250}` },
          body: JSON.stringify(body),
        }),
      })
    await payload.update({ collection: 'users', id: admin.id, data: { firstName: 'Changed' } })
    await payload.update({ collection: 'users', id: admin.id, data: { password: `${password}!` } })
    await post({ email, password: 'a wrong password' })
    expect((await post({ email, password: `${password}!` })).status).toBe(200)
    await payload.delete({ collection: 'users', id: admin.id })

    const own = await events({ account: { equals: `admin ${admin.id}` } })
    expect(own.map(({ event }) => event)).toEqual([
      'admin-created',
      'admin-password-changed',
      'admin-login',
      'admin-deleted',
    ])
    const all = JSON.stringify([await events(), sent])
    expect(all).toContain('admin-login-failed')
    expect(all).not.toContain(password)
    expect(all).not.toContain('a wrong password')
    expect(all).not.toContain(email)
    await payload.delete({
      collection: 'security-events',
      where: { and: [{ createdAt: { greater_than: started } }, { event: { in: ['admin-created', 'admin-password-changed', 'admin-login', 'admin-login-failed', 'admin-deleted'] } }] },
    })
  })

  it('can be read by admins only and changed by nobody over the API', async () => {
    const { access } = payload.collections['security-events'].config
    const as = (collection?: string) =>
      ({ req: { user: collection ? { id: 1, collection } : null, payload } }) as never
    expect(await access.read(as('users'))).toBe(true)
    expect(await access.read(as('customers'))).toBe(false)
    expect(await access.read(as())).toBe(false)
    for (const operation of ['create', 'update', 'delete'] as const)
      expect(await access[operation](as('users'))).toBe(false)
  })

  it('switches parts of the website off and on without a deployment', async () => {
    for (const name of ['aiChat', 'aiDrafts', 'signUp'] as const) {
      expect(await switchedOn(payload, name)).toBe(true)
      await payload.updateGlobal({ slug: 'site-switches', data: { [name]: false } })
      expect(await switchedOn(payload, name)).toBe(false)
      if (name === 'aiDrafts') {
        vi.stubEnv('N8N_ENQUIRY_WEBHOOK_URL', 'http://127.0.0.1:9/never')
        vi.stubEnv('N8N_WEBHOOK_SECRET', 'a'.repeat(40))
        vi.stubEnv('N8N_CALLBACK_SECRET', 'b'.repeat(40))
        const called = vi.spyOn(globalThis, 'fetch')
        expect(await requestEnquiryDraft(payload, 'form-submissions', 1)).toBe('off')
        expect(called).not.toHaveBeenCalled()
      }
      await payload.updateGlobal({ slug: 'site-switches', data: { [name]: true } })
    }
  })
})
