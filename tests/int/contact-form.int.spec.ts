// @vitest-environment node
import { createHmac, randomUUID } from 'node:crypto'
import { sql } from '@payloadcms/db-postgres'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const request = vi.hoisted(() => ({ headers: new Headers() }))
vi.mock('next/headers', () => ({ headers: async () => request.headers }))
vi.mock('@/lib/enquiry-assistant/request', () => ({ deferEnquiryDraft: async () => undefined }))

import config from '@/payload.config'
import { submitEnquiry } from '@/lib/website/contact-action'

let payload: Payload
const stamp = randomUUID().slice(0, 8)
const site = 'http://localhost:3000'

const fields = (changes: Record<string, string> = {}) => ({
  name: 'Ada Muster',
  email: `contact-${randomUUID().slice(0, 8)}-${stamp}@example.test`,
  company: 'Muster GmbH',
  topic: 'project',
  message: 'Guten Tag,\n\nwir brauchen eine neue Website.',
  ...changes,
})

async function send(changes: Record<string, string> = {}, extra: Record<string, string> = {}) {
  const form = new FormData()
  for (const [key, value] of Object.entries({ ...fields(changes), ...extra })) form.set(key, value)
  return (await submitEnquiry('de', form)).status
}

const stored = async () =>
  (
    await payload.find({
      collection: 'form-submissions',
      where: { email: { like: `-${stamp}@example.test` } },
      sort: '-id',
      pagination: false,
    })
  ).docs

describe('contact form', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })
  beforeEach(async () => {
    request.headers = new Headers({ origin: site })
    const bucket = createHmac('sha256', payload.secret).update('auth-limit:contact:all').digest('hex')
    await payload.db.drizzle.execute(
      sql`DELETE FROM rheino_auth.rate_limits WHERE bucket = ${bucket}`,
    )
  })
  afterAll(async () => {
    await payload.delete({
      collection: 'form-submissions',
      where: { email: { like: `-${stamp}@example.test` } },
    })
  })

  it('stores the known fields only, whatever else is sent', async () => {
    expect(
      await send({}, { status: 'sent', reply: 'x', replyHistory: 'x', id: '1', adminNotes: 'x' }),
    ).toBe('sent')
    const [doc] = await stored()
    expect(doc).toMatchObject({ name: 'Ada Muster', status: 'new', topic: 'project' })
    expect(doc.message).toContain('\n\n')
    expect(doc.reply ?? null).toBeNull()
    expect(doc.replyHistory ?? []).toEqual([])
  })

  it.each([
    ['a line break in the name', { name: 'Ada\r\nBcc: victim@example.test' }],
    ['a line break in the company', { company: 'X\nY' }],
    ['a hidden text direction change', { name: 'Ada \u202Egpj.exe' }],
    ['a null byte in the message', { message: `Hallo\u0000 ${'x'.repeat(20)}` }],
    ['a line break in the address', { email: 'a@example.test\nBcc: b@example.test' }],
    ['two addresses', { email: 'a@example.test,b@example.test' }],
    ['an unknown topic', { topic: 'admin' }],
    ['a too long message', { message: 'x'.repeat(4001) }],
    ['a too long name', { name: 'x'.repeat(101) }],
    ['an empty message', { message: '   ' }],
  ])('refuses %s', async (_, changes) => {
    const before = (await stored()).length
    expect(await send(changes)).toBe('invalid')
    expect(await stored()).toHaveLength(before)
  })

  it('refuses files and other values in place of the form', async () => {
    const form = new FormData()
    for (const [key, value] of Object.entries(fields())) form.set(key, value)
    form.set('message', new File(['x'.repeat(50)], 'message.txt'))
    expect((await submitEnquiry('de', form)).status).toBe('invalid')
    for (const value of [null, {}, 'x', []])
      expect((await submitEnquiry('de', value as never)).status).toBe('invalid')
  })

  it('refuses other websites', async () => {
    request.headers = new Headers({ origin: 'https://evil.example' })
    expect(await send()).toBe('unavailable')
    request.headers = new Headers({ 'sec-fetch-site': 'cross-site' })
    expect(await send()).toBe('unavailable')
  })

  it('stops repeated messages from one address', async () => {
    const email = `contact-repeat-${stamp}@example.test`
    const answers = await Promise.all(Array.from({ length: 6 }, () => send({ email })))
    expect(answers.filter((status) => status === 'sent')).toHaveLength(4)
    expect(answers.filter((status) => status === 'rateLimited')).toHaveLength(2)
  })
})
