// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { messageParagraphs, safeMessageLink } from '@/lib/messages/content'
import { MESSAGE_SYSTEM } from '@/lib/messages/lifecycle'
import { unreadMessageCount } from '@/lib/messages/unread'
import config from '@/payload.config'
import type { Customer, CustomerMessage, QuoteRequest, User } from '@/payload-types'

let payload: Payload
let admin: User
let customerA: Customer
let customerB: Customer
let unverified: Customer
let requestA: QuoteRequest
let requestB: QuoteRequest
let mailDir: string
const previousMailDir = process.env.RHEINO_LOCAL_MAIL_DIR
const stamp = randomUUID().slice(0, 8)
const system = { overrideAccess: true, context: { shopSystem: true } } as const
const asCustomer = (customer: Customer) => ({
  user: { ...customer, collection: 'customers' as const },
  overrideAccess: false,
})
const asAdmin = () => ({ user: { ...admin, collection: 'users' as const }, overrideAccess: false })

const customerData = (label: string, verified = true) => ({
  email: `messages-${label}-${stamp}@example.test`,
  password: `Messages password ${stamp}!`,
  firstName: `Test${label.toUpperCase()}`,
  lastName: 'Customer',
  businessConfirmedAt: new Date().toISOString(),
  _verified: verified,
})

const requestData = (customer: Customer) => ({
  customer: customer.id,
  status: 'new' as const,
  projectStatus: 'in_progress' as const,
  serviceTitle: 'Website',
  serviceSlug: 'websites',
  locale: 'de' as const,
  description: 'Eine neue Website für unser Restaurant.',
})

type Mail = { to: string; subject: string; html: string; text: string; replyTo?: string }
async function sentMails(): Promise<Mail[]> {
  const files = (await readdir(mailDir)).sort()
  return Promise.all(
    files.map(async (file) => JSON.parse(await readFile(join(mailDir, file), 'utf8'))),
  )
}

async function draft(data: Partial<CustomerMessage> = {}) {
  return payload.create({
    collection: 'customer-messages',
    data: {
      customer: customerA.id,
      subject: 'Abschnitt 2 ist fertig',
      body: 'Hallo,\n\nder zweite Abschnitt ist live.\nSchauen Sie gern rein.',
      locale: 'de',
      ...data,
    } as CustomerMessage,
    ...asAdmin(),
  })
}

const send = (id: number) =>
  payload.update({ collection: 'customer-messages', id, data: { status: 'sent' }, ...asAdmin() })

describe('customer messages', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    mailDir = await mkdtemp(join(tmpdir(), 'rheino-messages-'))
    process.env.RHEINO_LOCAL_MAIL_DIR = mailDir
    customerA = await payload.create({ collection: 'customers', data: customerData('a') })
    customerB = await payload.create({ collection: 'customers', data: customerData('b') })
    unverified = await payload.create({ collection: 'customers', data: customerData('u', false) })
    admin = await payload.create({
      collection: 'users',
      data: {
        email: `messages-admin-${stamp}@example.test`,
        password: `Messages admin ${stamp}!`,
        firstName: 'Shop',
        lastName: 'Admin',
      },
    })
    requestA = await payload.create({
      collection: 'quote-requests',
      data: requestData(customerA),
      ...system,
    })
    requestB = await payload.create({
      collection: 'quote-requests',
      data: requestData(customerB),
      ...system,
    })
  })

  beforeEach(async () => {
    for (const file of await readdir(mailDir)) await rm(join(mailDir, file))
  })

  afterAll(async () => {
    // Deleting the customers also deletes their messages and quote requests.
    await payload.delete({
      collection: 'customers',
      where: { id: { in: [customerA.id, customerB.id, unverified.id] } },
    })
    await payload.delete({ collection: 'users', id: admin.id })
    await rm(mailDir, { recursive: true, force: true })
    process.env.RHEINO_LOCAL_MAIL_DIR = previousMailDir
  })

  it('splits paragraphs and accepts only safe links', () => {
    expect(messageParagraphs('One\nline two\n\n  \n\nThree\r\n\r\nFour')).toEqual([
      'One\nline two',
      'Three',
      'Four',
    ])
    expect(safeMessageLink('https://staging.example.com/a')).toBe('https://staging.example.com/a')
    expect(safeMessageLink('http://localhost:3000/x')).toBe('http://localhost:3000/x')
    expect(safeMessageLink('http://example.com')).toBeNull()
    expect(safeMessageLink('javascript:alert(1)')).toBeNull()
    expect(safeMessageLink('https://user:pw@example.com')).toBeNull()
  })

  it('emails a message once when it is sent and shows it only to its customer', async () => {
    const message = await draft({ link: { url: 'https://staging.example.com', label: 'Ansehen' } })
    expect(await sentMails()).toHaveLength(0)

    // Drafts are hidden from the customer.
    const hidden = await payload.find({ collection: 'customer-messages', ...asCustomer(customerA) })
    expect(hidden.docs.map((doc) => doc.id)).not.toContain(message.id)

    const sent = await send(message.id)
    expect(sent.status).toBe('sent')
    expect(sent.sentAt).toBeTruthy()

    const mails = await sentMails()
    expect(mails).toHaveLength(1)
    expect(mails[0].to).toBe(customerA.email)
    expect(mails[0].subject).toBe('Rheino – Abschnitt 2 ist fertig')
    expect(mails[0].text).toContain('der zweite Abschnitt ist live.')
    expect(mails[0].text).toContain('Ansehen: https://staging.example.com/')
    expect(mails[0].text).toContain(`/account/messages/${message.id}`)
    expect(mails[0].html).toContain('<br>')

    const stored = await payload.findByID({ collection: 'customer-messages', id: message.id })
    expect(stored.emailedAt).toBeTruthy()

    // Saving again (or marking read) never sends a second email.
    await payload.update({
      collection: 'customer-messages',
      id: message.id,
      data: { status: 'sent' },
      ...asAdmin(),
    })
    await payload.update({
      collection: 'customer-messages',
      id: message.id,
      data: { readAt: new Date().toISOString() },
      overrideAccess: true,
      context: MESSAGE_SYSTEM,
    })
    expect(await sentMails()).toHaveLength(1)

    const own = await payload.find({ collection: 'customer-messages', ...asCustomer(customerA) })
    expect(own.docs.map((doc) => doc.id)).toContain(message.id)
    const foreign = await payload.find({
      collection: 'customer-messages',
      ...asCustomer(customerB),
    })
    expect(foreign.docs.map((doc) => doc.id)).not.toContain(message.id)
    await expect(
      payload.findByID({
        collection: 'customer-messages',
        id: message.id,
        ...asCustomer(customerB),
      }),
    ).rejects.toThrow()
  })

  it('hides messages from visitors and lets customers write nothing', async () => {
    const message = await draft()
    await send(message.id)
    await expect(
      payload.find({ collection: 'customer-messages', overrideAccess: false }),
    ).rejects.toThrow()
    await expect(
      payload.create({
        collection: 'customer-messages',
        data: { customer: customerA.id, subject: 'x', body: 'x', locale: 'de', status: 'draft' },
        ...asCustomer(customerA),
      }),
    ).rejects.toThrow()
    await expect(
      payload.update({
        collection: 'customer-messages',
        id: message.id,
        data: { readAt: new Date().toISOString() },
        ...asCustomer(customerA),
      }),
    ).rejects.toThrow()
    await expect(
      payload.delete({ collection: 'customer-messages', id: message.id, ...asCustomer(customerA) }),
    ).rejects.toThrow()
  })

  it('keeps a sent message as sent', async () => {
    const message = await draft()
    await send(message.id)
    const kept = await payload.update({
      collection: 'customer-messages',
      id: message.id,
      data: { subject: 'Changed', body: 'Changed', customer: customerB.id },
      depth: 0,
      ...asAdmin(),
    })
    expect(kept.subject).toBe('Abschnitt 2 ist fertig')
    expect(kept.customer).toBe(customerA.id)
    await expect(
      payload.update({
        collection: 'customer-messages',
        id: message.id,
        data: { status: 'draft' },
        ...asAdmin(),
      }),
    ).rejects.toThrow(/status/)
  })

  it('ignores system fields written by the admin', async () => {
    const message = await draft({
      readAt: new Date().toISOString(),
      emailedAt: new Date().toISOString(),
    })
    expect(message.readAt).toBeFalsy()
    expect(message.emailedAt).toBeFalsy()
    expect(message.sentAt).toBeFalsy()
  })

  it('refuses to send to a customer who has not confirmed their email', async () => {
    const message = await draft({ customer: unverified.id })
    await expect(send(message.id)).rejects.toThrow()
    expect(await sentMails()).toHaveLength(0)
  })

  it('refuses to send to a suspended customer', async () => {
    const message = await draft({ customer: customerB.id })
    await payload.update({ collection: 'customers', id: customerB.id, data: { suspended: true } })
    try {
      await expect(send(message.id)).rejects.toThrow()
    } finally {
      await payload.update({
        collection: 'customers',
        id: customerB.id,
        data: { suspended: false },
      })
    }
  })

  it('links only a project of the same customer', async () => {
    await expect(
      draft({ project: { relationTo: 'quote-requests', value: requestB.id } }),
    ).rejects.toThrow()
    const message = await draft({ project: { relationTo: 'quote-requests', value: requestA.id } })
    const project = message.project
    expect(project?.relationTo).toBe('quote-requests')
    const value = project?.value
    expect(typeof value === 'object' ? value?.id : value).toBe(requestA.id)
  })

  it('counts unread messages for the customer', async () => {
    const before = await unreadMessageCount(payload, customerA)
    const message = await draft()
    expect(await unreadMessageCount(payload, customerA)).toBe(before)
    await send(message.id)
    expect(await unreadMessageCount(payload, customerA)).toBe(before + 1)
    await payload.update({
      collection: 'customer-messages',
      id: message.id,
      data: { readAt: new Date().toISOString() },
      overrideAccess: true,
      context: MESSAGE_SYSTEM,
    })
    expect(await unreadMessageCount(payload, customerA)).toBe(before)
  })
})
