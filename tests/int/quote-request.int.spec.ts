// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { quotePath, quoteSelectionPath } from '@/lib/pages'
import { cleanDescription, createQuoteRequest } from '@/lib/shop/quote-request'
import type { Answers } from '@/lib/shop/types'
import config from '@/payload.config'
import type { Customer, Service, ShopSetting } from '@/payload-types'

let payload: Payload
let customer: Customer
let service: Service
let quoteService: Service
let closedService: Service
let outbox: string
let previousSettings: ShopSetting
const stamp = randomUUID().slice(0, 8)
const ownerEmail = `owner-quote-${stamp}@example.test`
const previousMailDir = process.env.RHEINO_LOCAL_MAIL_DIR
const description = 'We need a new website for our restaurant in Cologne.'
const requests: number[] = []
const services: number[] = []

type Mail = { to: string; subject: string; html: string; text?: string }
async function mails(to: string): Promise<Mail[]> {
  const files = await readdir(outbox).catch(() => [] as string[])
  const all = await Promise.all(
    files.map(async (file) => JSON.parse(await readFile(join(outbox, file), 'utf8')) as Mail),
  )
  return all.filter((mail) => mail.to === to)
}

async function answersFor(doc: Service): Promise<Answers> {
  const rows = doc.ordering!.questions!
  return Object.fromEntries(rows.map((row) => [row.id!, row.answers![0].id!]))
}

async function send(
  doc: Service,
  extra: { answers?: Answers; description?: string; locale?: 'de' | 'en' } = {},
) {
  const result = await createQuoteRequest(payload, {
    customer,
    locale: extra.locale ?? 'en',
    slug: doc.slug,
    answers: extra.answers ?? (await answersFor(doc)),
    description: extra.description ?? description,
  })
  if ('id' in result) requests.push(result.id)
  return result
}

async function count() {
  const { totalDocs } = await payload.find({
    collection: 'quote-requests',
    where: { customer: { equals: customer.id } },
    depth: 0,
    limit: 1,
  })
  return totalDocs
}

async function createService(mode: 'order' | 'quote' | 'off', label: string) {
  const doc = await payload.create({
    collection: 'services',
    data: {
      slug: `quote-request-${label}-${stamp}`,
      sortOrder: 900,
      title: `Website ${label}`,
      summary: 'Quote request test service.',
      ordering: {
        mode,
        baseName: 'Simple website',
        basePrice: 20000,
        baseDays: 7,
        questions: [
          { question: 'Design', answers: [{ label: 'Simple design' }, { label: 'Custom design' }] },
          { question: 'Hosting', answers: [{ label: 'My own' }, { label: 'Set up for me' }] },
        ],
      },
      _status: 'published',
    },
  })
  services.push(doc.id)
  return doc
}

describe('quote requests', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    outbox = await mkdtemp(join(tmpdir(), 'rheino-quote-mail-'))
    process.env.RHEINO_LOCAL_MAIL_DIR = outbox
    previousSettings = await payload.findGlobal({ slug: 'shop-settings' })
    await payload.updateGlobal({ slug: 'shop-settings', data: { orderNotificationEmail: ownerEmail } })
    customer = await payload.create({
      collection: 'customers',
      data: {
        email: `quote-request-${stamp}@example.test`,
        password: `Quote request password ${stamp}!`,
        firstName: 'Test',
        lastName: 'Customer',
        businessConfirmedAt: new Date().toISOString(),
        _verified: true,
      },
    })
    service = await createService('order', 'order')
    quoteService = await createService('quote', 'quote')
    closedService = await createService('off', 'off')
    // English texts for the page-language snapshot.
    for (const doc of [service]) {
      const rows = doc.ordering!.questions!
      await payload.update({
        collection: 'services',
        id: doc.id,
        locale: 'en',
        data: {
          title: 'Website order',
          summary: 'Quote request test service.',
          ordering: {
            questions: rows.map((row, index) => ({
              id: row.id,
              question: `English question ${index + 1}`,
              answers: row.answers!.map((answer, position) => ({
                id: answer.id,
                label: `English answer ${index + 1}.${position + 1}`,
              })),
            })),
          },
        },
      })
    }
  })

  afterAll(async () => {
    for (const id of requests)
      await payload.delete({ collection: 'quote-requests', id, overrideAccess: true }).catch(() => {})
    for (const id of services) await payload.delete({ collection: 'services', id }).catch(() => {})
    await payload.delete({ collection: 'customers', id: customer.id }).catch(() => {})
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: { orderNotificationEmail: previousSettings.orderNotificationEmail ?? null },
    })
    await rm(outbox, { recursive: true, force: true })
    if (previousMailDir === undefined) delete process.env.RHEINO_LOCAL_MAIL_DIR
    else process.env.RHEINO_LOCAL_MAIL_DIR = previousMailDir
    await payload.destroy()
  })

  it('builds the quote paths', () => {
    expect(quotePath('websites')).toBe('/services/websites/quote')
    expect(quoteSelectionPath('websites', {})).toBe('/services/websites/quote')
    expect(quoteSelectionPath('websites', { a1: 'b2', c3: 'd4' })).toBe(
      '/services/websites/quote?answers=a1:b2,c3:d4',
    )
  })

  it('stores a request with the answers and description in the page language', async () => {
    const result = await send(service)
    expect(result).toHaveProperty('id')
    const stored = await payload.findByID({
      collection: 'quote-requests',
      id: (result as { id: number }).id,
      depth: 0,
    })
    expect(stored.number).toMatch(/^A-\d{4}-\d{4}$/)
    expect(stored.status).toBe('new')
    expect(stored.customer).toBe(customer.id)
    expect(stored.service).toBe(service.id)
    expect(stored.serviceSlug).toBe(service.slug)
    expect(stored.serviceTitle).toBe('Website order')
    expect(stored.locale).toBe('en')
    expect(stored.description).toBe(description)
    expect(stored.answers?.map((answer) => [answer.question, answer.answer])).toEqual([
      ['English question 1', 'English answer 1.1'],
      ['English question 2', 'English answer 2.1'],
    ])
  })

  it('works for quote-mode services and while online ordering is closed', async () => {
    await payload.updateGlobal({ slug: 'shop-settings', data: { orderingEnabled: false } })
    try {
      expect(await send(quoteService)).toHaveProperty('id')
      expect(await send(service, { locale: 'de' })).toHaveProperty('id')
    } finally {
      await payload.updateGlobal({
        slug: 'shop-settings',
        data: { orderingEnabled: previousSettings.orderingEnabled ?? false },
      })
    }
  })

  it('refuses services that are off', async () => {
    const before = await count()
    expect(await send(closedService, { answers: {} })).toEqual({ error: 'offerChanged' })
    const missing = await createQuoteRequest(payload, {
      customer,
      locale: 'en',
      slug: `does-not-exist-${stamp}`,
      answers: {},
      description,
    })
    expect(missing).toEqual({ error: 'offerChanged' })
    expect(await count()).toBe(before)
  })

  it('refuses a missing, unknown or inactive answer', async () => {
    const before = await count()
    const valid = await answersFor(service)
    const [first, second] = Object.keys(valid)
    expect(await send(service, { answers: { [first]: valid[first] } })).toEqual({
      error: 'offerChanged',
    })
    expect(await send(service, { answers: { ...valid, [second]: 'nope' } })).toEqual({
      error: 'offerChanged',
    })
    const rows = service.ordering!.questions!
    await payload.update({
      collection: 'services',
      id: service.id,
      data: {
        ordering: {
          questions: rows.map((row, index) => ({ ...row, active: index !== 0 })),
        },
      },
    })
    try {
      expect(await send(service, { answers: valid })).toEqual({ error: 'offerChanged' })
    } finally {
      await payload.update({
        collection: 'services',
        id: service.id,
        data: { ordering: { questions: rows.map((row) => ({ ...row, active: true })) } },
      })
    }
    expect(await count()).toBe(before)
  })

  it('refuses a description shorter than 20 or longer than 5000 characters', async () => {
    const before = await count()
    expect(await send(service, { description: 'x'.repeat(19) })).toEqual({
      error: 'descriptionLength',
    })
    expect(await send(service, { description: `   ${'x'.repeat(10)}   ` })).toEqual({
      error: 'descriptionLength',
    })
    expect(await send(service, { description: 'x'.repeat(5001) })).toEqual({
      error: 'descriptionLength',
    })
    expect(await count()).toBe(before)
    expect(await send(service, { description: 'x'.repeat(5000) })).toHaveProperty('id')
  })

  it('keeps line breaks and strips other control characters', async () => {
    expect(cleanDescription('Line one\r\nLine two\u0007')).toBe('Line one\nLine two')
    expect(cleanDescription(42)).toBe('')
    const result = await send(service, {
      description: 'Line one\r\nLine two\u0007 and\tsome more words',
    })
    const stored = await payload.findByID({
      collection: 'quote-requests',
      id: (result as { id: number }).id,
      depth: 0,
    })
    expect(stored.description).toBe('Line one\nLine two and\tsome more words')
  })

  it('emails the owner', async () => {
    const result = await send(service)
    const stored = await payload.findByID({
      collection: 'quote-requests',
      id: (result as { id: number }).id,
      depth: 0,
    })
    const mail = (await mails(ownerEmail)).find((entry) => entry.subject.includes(stored.number!))
    expect(mail).toBeTruthy()
    expect(mail!.html).toContain(`/admin/collections/quote-requests/${stored.id}`)
    expect(mail!.html).toContain(customer.email)
  })

  it('a reply marks the request answered once', async () => {
    const created = await send(service, { description: `${description} First request.` })
    const id = (created as { id: number }).id
    const update = (data: Record<string, unknown>) =>
      payload.update({
        collection: 'quote-requests',
        id,
        data,
        overrideAccess: true,
        context: { shopSystem: true },
      })
    const first = await update({ reply: 'Thanks, we will send a bill.' })
    expect(first.status).toBe('answered')
    expect(first.repliedAt).toBeTruthy()
    const second = await update({ reply: 'Thanks, we will send a bill soon.' })
    expect(second.status).toBe('answered')
    expect(second.repliedAt).toBe(first.repliedAt)

    const other = await send(service, { description: `${description} Second request.` })
    const declined = await payload.update({
      collection: 'quote-requests',
      id: (other as { id: number }).id,
      data: { reply: 'Sorry, not possible.', status: 'declined' },
      overrideAccess: true,
    })
    expect(declined.status).toBe('declined')
    expect(declined.repliedAt).toBeTruthy()

    const untouched = await send(service, { description: `${description} Third request.` })
    const note = await payload.update({
      collection: 'quote-requests',
      id: (untouched as { id: number }).id,
      data: { status: 'in_review' },
      overrideAccess: true,
    })
    expect(note.status).toBe('in_review')
    expect(note.repliedAt).toBeFalsy()
  })
})
