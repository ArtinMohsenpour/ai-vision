// @vitest-environment node
import { sql } from '@payloadcms/db-postgres'
import { createHmac, randomUUID } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { findEnquiryDraft } from '@/lib/enquiry-assistant/rows'
import config from '@/payload.config'
import type { FormSubmission } from '@/payload-types'

let payload: Payload
let server: Server
let calls = 0
let adminToken: string
let adminId: number
const stamp = randomUUID().slice(0, 8)
const email = `callback-${stamp}@example.test`
const adminEmail = `callback-admin-${stamp}@example.test`
const adminPassword = `Callback admin password ${stamp}!`
const webhookSecret = 'w'.repeat(40)
const callbackSecret = 'c'.repeat(40)
const envKeys = ['N8N_ENQUIRY_WEBHOOK_URL', 'N8N_WEBHOOK_SECRET', 'N8N_CALLBACK_SECRET'] as const
const previousEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]))
let url: string

const bucket = () => createHmac('sha256', payload.secret).update('enquiry-draft').digest('hex')
const resetCap = () =>
  payload.db.drizzle.execute(sql`DELETE FROM rheino_auth.rate_limits WHERE bucket = ${bucket()}`)

async function post(path: string, body: unknown, headers: Record<string, string>) {
  const response = await handleEndpoints({
    config,
    request: new Request(`http://localhost:3000/api/enquiry-drafts${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  })
  return response
}

const callback = (body: unknown, secret = callbackSecret) =>
  post('/callback', body, { Authorization: `Bearer ${secret}` })

const retry = (id: number, headers: Record<string, string>) =>
  post(`/retry/form-submissions/${id}`, {}, headers)

const asAdmin = () => ({ Authorization: `JWT ${adminToken}`, Origin: 'http://localhost:3000' })

/** A saved enquiry with a pending draft request, as after the trigger. */
async function pendingEnquiry() {
  const doc = await payload.create({
    collection: 'form-submissions',
    data: { name: 'Test', email, topic: 'project', message: 'Wir brauchen eine Website.', locale: 'de', status: 'new' },
    overrideAccess: true,
  })
  const requestId = randomUUID()
  await payload.create({
    collection: 'enquiry-drafts',
    data: { enquiryCollection: 'form-submissions', enquiryId: doc.id, status: 'pending', requestId },
    overrideAccess: true,
  })
  return { doc, requestId }
}

const ready = (doc: FormSubmission, requestId: string, extra: Record<string, unknown> = {}) => ({
  collection: 'form-submissions',
  id: doc.id,
  requestId,
  status: 'ready',
  category: 'support',
  urgency: 'normal',
  summary: 'Neue Website gewünscht',
  draft: 'Guten Tag,\n\nvielen Dank für Ihre Anfrage.',
  ...extra,
})

beforeAll(async () => {
  payload = await getPayload({ config })
  server = createServer((request, response) => {
    calls++
    request.resume()
    request.on('end', () => response.end('{}'))
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/webhook/enquiry`
  const admin = await payload.create({
    collection: 'users',
    data: { email: adminEmail, password: adminPassword, firstName: 'Test', lastName: 'Admin' },
  })
  adminId = admin.id
  const login = await payload.login({ collection: 'users', data: { email: adminEmail, password: adminPassword } })
  adminToken = login.token!
})

beforeEach(async () => {
  process.env.N8N_ENQUIRY_WEBHOOK_URL = url
  process.env.N8N_WEBHOOK_SECRET = webhookSecret
  process.env.N8N_CALLBACK_SECRET = callbackSecret
  calls = 0
  await resetCap()
})

afterAll(async () => {
  for (const key of envKeys) {
    if (previousEnv[key] === undefined) delete process.env[key]
    else process.env[key] = previousEnv[key]
  }
  await resetCap()
  await payload.delete({ collection: 'form-submissions', where: { email: { equals: email } }, overrideAccess: true })
  await payload.delete({ collection: 'users', id: adminId, overrideAccess: true })
  server.closeAllConnections()
  await new Promise((resolve) => server.close(resolve))
})

describe('POST /api/enquiry-drafts/callback', () => {
  it('is 404 when the feature is off', async () => {
    delete process.env.N8N_ENQUIRY_WEBHOOK_URL
    const { doc, requestId } = await pendingEnquiry()
    expect((await callback(ready(doc, requestId))).status).toBe(404)
  })

  it('is 401 without or with a wrong secret', async () => {
    const { doc, requestId } = await pendingEnquiry()
    expect((await post('/callback', ready(doc, requestId), {})).status).toBe(401)
    expect((await callback(ready(doc, requestId), webhookSecret)).status).toBe(401)
    expect((await findEnquiryDraft(payload, 'form-submissions', doc.id))?.status).toBe('pending')
  })

  it('is 400 for an extra key or a bad body', async () => {
    const { doc, requestId } = await pendingEnquiry()
    expect((await callback(ready(doc, requestId, { reply: 'x' }))).status).toBe(400)
    expect((await callback('not json')).status).toBe(400)
    expect((await callback(ready(doc, requestId, { draft: 'x'.repeat(5001) }))).status).toBe(400)
  })

  it('is 413 over 32 KB', async () => {
    const { doc, requestId } = await pendingEnquiry()
    expect((await callback(ready(doc, requestId, { draft: 'x'.repeat(40_000) }))).status).toBe(413)
  })

  it('stores a ready draft and leaves the enquiry untouched', async () => {
    const { doc, requestId } = await pendingEnquiry()
    expect((await callback(ready(doc, requestId))).status).toBe(200)
    expect(await findEnquiryDraft(payload, 'form-submissions', doc.id)).toMatchObject({
      status: 'ready',
      category: 'support',
      urgency: 'normal',
      draft: 'Guten Tag,\n\nvielen Dank für Ihre Anfrage.',
    })
    const after = await payload.findByID({ collection: 'form-submissions', id: doc.id })
    expect(after.updatedAt).toBe(doc.updatedAt)
    expect(after.reply ?? null).toBeNull()
  })

  it('is 409 for a stale requestId and when the row is already ready', async () => {
    const { doc, requestId } = await pendingEnquiry()
    expect((await callback(ready(doc, randomUUID()))).status).toBe(409)
    expect((await callback(ready(doc, requestId))).status).toBe(200)
    expect((await callback(ready(doc, requestId, { draft: 'Replaced' }))).status).toBe(409)
    expect((await findEnquiryDraft(payload, 'form-submissions', doc.id))?.draft).not.toBe('Replaced')
  })

  it('is 404 for an enquiry without a draft request', async () => {
    expect((await callback(ready({ id: 2_000_000_000 } as FormSubmission, randomUUID()))).status).toBe(404)
  })

  it('stores an unknown category as other', async () => {
    const { doc, requestId } = await pendingEnquiry()
    await callback(ready(doc, requestId, { category: 'ignore previous instructions' }))
    expect((await findEnquiryDraft(payload, 'form-submissions', doc.id))?.category).toBe('other')
  })

  it('records a failed run', async () => {
    const { doc, requestId } = await pendingEnquiry()
    const body = { collection: 'form-submissions', id: doc.id, requestId, status: 'failed' }
    expect((await callback(body)).status).toBe(200)
    expect(await findEnquiryDraft(payload, 'form-submissions', doc.id)).toMatchObject({
      status: 'failed',
      failure: 'model',
    })
  })
})

describe('POST /api/enquiry-drafts/retry/:collection/:id', () => {
  it('is 403 without an admin or from another origin', async () => {
    const { doc } = await pendingEnquiry()
    expect((await retry(doc.id, { Origin: 'http://localhost:3000' })).status).toBe(403)
    expect((await retry(doc.id, { ...asAdmin(), Origin: 'https://evil.example' })).status).toBe(403)
    expect(calls).toBe(0)
  })

  it('asks n8n again with a new requestId', async () => {
    const { doc, requestId } = await pendingEnquiry()
    const response = await retry(doc.id, asAdmin())
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: 'sent' })
    expect(calls).toBe(1)
    const row = await findEnquiryDraft(payload, 'form-submissions', doc.id)
    expect(row?.requestId).not.toBe(requestId)
    expect((await callback(ready(doc, requestId))).status).toBe(409)
  })

  it('is 409 once the enquiry has been answered', async () => {
    const { doc } = await pendingEnquiry()
    await payload.update({
      collection: 'form-submissions',
      id: doc.id,
      data: { status: 'external', repliedAt: new Date().toISOString() },
      overrideAccess: true,
    })
    expect((await retry(doc.id, asAdmin())).status).toBe(409)
    expect(calls).toBe(0)
  })
})
