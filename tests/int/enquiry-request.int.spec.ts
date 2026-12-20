// @vitest-environment node
import { sql } from '@payloadcms/db-postgres'
import { createHmac, randomUUID } from 'node:crypto'
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { getPayload, type Payload } from 'payload'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { buildDraftRequest, maskContactDetails } from '@/lib/enquiry-assistant/request-body'
import { requestEnquiryDraft, webhookTimeout } from '@/lib/enquiry-assistant/request'
import { findEnquiryDraft } from '@/lib/enquiry-assistant/rows'
import config from '@/payload.config'
import type { FormSubmission, QuoteRequest } from '@/payload-types'

let payload: Payload
let server: Server
let url: string
const stamp = randomUUID().slice(0, 8)
const email = `request-${stamp}@example.test`
const webhookSecret = 'w'.repeat(40)
const callbackSecret = 'c'.repeat(40)
const envKeys = [
  'N8N_ENQUIRY_WEBHOOK_URL',
  'N8N_WEBHOOK_SECRET',
  'N8N_CALLBACK_SECRET',
  'ENQUIRY_DRAFT_DAILY_LIMIT',
] as const
const previousEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]))

/** What the stand-in n8n does next, and what it received. */
let reply: 'ok' | 'error' | 'slow' = 'ok'
let received: { headers: IncomingHttpHeaders; body: Record<string, unknown> }[] = []

const bucket = () => createHmac('sha256', payload.secret).update('enquiry-draft').digest('hex')
const resetCap = () =>
  payload.db.drizzle.execute(sql`DELETE FROM rheino_auth.rate_limits WHERE bucket = ${bucket()}`)

function configure(overrides: Partial<Record<(typeof envKeys)[number], string | undefined>> = {}) {
  const values = {
    N8N_ENQUIRY_WEBHOOK_URL: url,
    N8N_WEBHOOK_SECRET: webhookSecret,
    N8N_CALLBACK_SECRET: callbackSecret,
    ENQUIRY_DRAFT_DAILY_LIMIT: '50',
    ...overrides,
  }
  for (const key of envKeys) {
    if (values[key] === undefined) delete process.env[key]
    else process.env[key] = values[key]
  }
}

async function submission(message = 'Bitte rufen Sie mich an: +49 221 1234567 oder a@b.de.') {
  return payload.create({
    collection: 'form-submissions',
    data: { name: 'Erika Muster', email, company: 'Muster GmbH', topic: 'project', message, locale: 'de', status: 'new' },
    overrideAccess: true,
  })
}

beforeAll(async () => {
  payload = await getPayload({ config })
  server = createServer((request, response) => {
    let data = ''
    request.on('data', (chunk) => (data += chunk))
    request.on('end', () => {
      received.push({ headers: request.headers, body: JSON.parse(data || '{}') })
      if (reply === 'slow') setTimeout(() => response.end('{}'), 500)
      else {
        response.statusCode = reply === 'ok' ? 200 : 500
        response.end('{}')
      }
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/webhook/enquiry`
})

beforeEach(async () => {
  reply = 'ok'
  received = []
  webhookTimeout.ms = 5000
  configure()
  await resetCap()
})

afterEach(() => {
  webhookTimeout.ms = 5000
})

afterAll(async () => {
  for (const key of envKeys) {
    if (previousEnv[key] === undefined) delete process.env[key]
    else process.env[key] = previousEnv[key]
  }
  await resetCap()
  await payload.delete({ collection: 'form-submissions', where: { email: { equals: email } }, overrideAccess: true })
  server.closeAllConnections()
  await new Promise((resolve) => server.close(resolve))
})

describe('draft request body', () => {
  it('contact body has no name, email or company', async () => {
    const doc = await submission()
    const body = buildDraftRequest(doc, 'form-submissions', 'r1')
    expect(Object.keys(body).sort()).toEqual(['collection', 'id', 'locale', 'message', 'requestId', 'topic'])
    const text = JSON.stringify(body)
    expect(text).not.toContain('Erika')
    expect(text).not.toContain('Muster GmbH')
    expect(text).not.toContain(email)
  })

  it('quote body has service, description and answers but no customer', () => {
    const quote = {
      id: 7,
      customer: 3,
      locale: 'en',
      serviceTitle: 'Website',
      description: 'Shop for a bakery, mail me at owner@bakery.de',
      answers: [{ question: 'Pages?', answer: 'Up to 5' }],
    } as unknown as QuoteRequest
    expect(buildDraftRequest(quote, 'quote-requests', 'r2')).toEqual({
      collection: 'quote-requests',
      id: 7,
      requestId: 'r2',
      locale: 'en',
      serviceTitle: 'Website',
      description: 'Shop for a bakery, mail me at [email]',
      answers: [{ question: 'Pages?', answer: 'Up to 5' }],
    })
  })

  it('masks emails and phone numbers', () => {
    expect(maskContactDetails('a@b.de')).toBe('[email]')
    expect(maskContactDetails('Tel +49 221 1234567.')).toBe('Tel [phone].')
    expect(maskContactDetails('Tel (0221) 123 45 67')).toBe('Tel [phone]')
    expect(maskContactDetails('0171/1234567')).toBe('[phone]')
  })

  it('leaves dates, postcodes and small numbers alone', () => {
    const text = 'Start 2026-12-19 or 01.02.2027 in 50667 Köln, call 5 times, budget 12000 EUR'
    expect(maskContactDetails(text)).toBe(text)
  })
})

describe('requestEnquiryDraft', () => {
  it('is off when the URL is unset: no row, no call', async () => {
    configure({ N8N_ENQUIRY_WEBHOOK_URL: undefined })
    const doc = await submission()
    expect(await requestEnquiryDraft(payload, 'form-submissions', doc.id)).toBe('off')
    expect(received).toHaveLength(0)
    expect(await findEnquiryDraft(payload, 'form-submissions', doc.id)).toBeUndefined()
  })

  it('is off when a secret is shorter than 32 characters', async () => {
    configure({ N8N_CALLBACK_SECRET: 'short' })
    const doc = await submission()
    expect(await requestEnquiryDraft(payload, 'form-submissions', doc.id)).toBe('off')
    expect(received).toHaveLength(0)
  })

  it('sends the masked body with the secret header and leaves the row pending', async () => {
    const doc = await submission()
    expect(await requestEnquiryDraft(payload, 'form-submissions', doc.id)).toBe('sent')
    expect(received).toHaveLength(1)
    expect(received[0].headers['x-rheino-secret']).toBe(webhookSecret)
    expect(received[0].body.message).toBe('Bitte rufen Sie mich an: [phone] oder [email].')
    const row = await findEnquiryDraft(payload, 'form-submissions', doc.id)
    expect(row?.status).toBe('pending')
    expect(row?.requestId).toBe(received[0].body.requestId)
  })

  it('marks the draft failed when n8n answers 500, and leaves the enquiry unchanged', async () => {
    reply = 'error'
    const doc = await submission()
    expect(await requestEnquiryDraft(payload, 'form-submissions', doc.id)).toBe('failed')
    const row = await findEnquiryDraft(payload, 'form-submissions', doc.id)
    expect(row).toMatchObject({ status: 'failed', failure: 'unreachable' })
    const after = (await payload.findByID({ collection: 'form-submissions', id: doc.id })) as FormSubmission
    expect(after.updatedAt).toBe(doc.updatedAt)
    expect(after.status).toBe('new')
  })

  it('marks the draft failed when n8n is too slow', async () => {
    reply = 'slow'
    webhookTimeout.ms = 100
    const doc = await submission()
    expect(await requestEnquiryDraft(payload, 'form-submissions', doc.id)).toBe('failed')
    expect(await findEnquiryDraft(payload, 'form-submissions', doc.id)).toMatchObject({
      status: 'failed',
      failure: 'unreachable',
    })
  })

  it('marks the draft failed when nothing listens at the URL', async () => {
    configure({ N8N_ENQUIRY_WEBHOOK_URL: 'http://127.0.0.1:9/webhook/enquiry' })
    const doc = await submission()
    expect(await requestEnquiryDraft(payload, 'form-submissions', doc.id)).toBe('failed')
  })

  it('stops at the daily cap without calling n8n', async () => {
    configure({ ENQUIRY_DRAFT_DAILY_LIMIT: '1' })
    const first = await submission()
    const second = await submission()
    expect(await requestEnquiryDraft(payload, 'form-submissions', first.id)).toBe('sent')
    expect(await requestEnquiryDraft(payload, 'form-submissions', second.id)).toBe('capped')
    expect(received).toHaveLength(1)
    expect((await findEnquiryDraft(payload, 'form-submissions', second.id))?.status).toBe('capped')
  })

  it('a second request replaces the requestId of the first', async () => {
    const doc = await submission()
    await requestEnquiryDraft(payload, 'form-submissions', doc.id)
    await requestEnquiryDraft(payload, 'form-submissions', doc.id)
    expect(received).toHaveLength(2)
    expect(received[0].body.requestId).not.toBe(received[1].body.requestId)
    const row = await findEnquiryDraft(payload, 'form-submissions', doc.id)
    expect(row?.requestId).toBe(received[1].body.requestId)
  })
})
