// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { findEnquiryDraft } from '@/lib/enquiry-assistant/rows'
import type { EnquiryCollection } from '@/lib/enquiry-assistant/types'
import config from '@/payload.config'
import type { Customer, User } from '@/payload-types'

let payload: Payload
let customer: Customer
let admin: User
const stamp = randomUUID().slice(0, 8)
const system = { overrideAccess: true, context: { shopSystem: true } } as const

const asCustomer = (doc: Customer) => ({ ...doc, collection: 'customers' as const })
const asAdmin = (doc: User) => ({ ...doc, collection: 'users' as const })

async function createQuote() {
  return payload.create({
    collection: 'quote-requests',
    data: {
      customer: customer.id,
      status: 'new',
      projectStatus: 'quote_only',
      serviceTitle: 'Website',
      serviceSlug: 'websites',
      locale: 'de',
      description: 'Wir brauchen eine neue Website für unser Restaurant in Köln.',
    },
    ...system,
  })
}

async function createSubmission() {
  return payload.create({
    collection: 'form-submissions',
    data: {
      name: 'Test Person',
      email: `drafts-${stamp}@example.test`,
      topic: 'project',
      message: 'Wir brauchen Hilfe mit einer Website.',
      locale: 'de',
      status: 'new',
    },
    overrideAccess: true,
  })
}

async function createDraft(collection: EnquiryCollection, id: number) {
  return payload.create({
    collection: 'enquiry-drafts',
    data: {
      enquiryCollection: collection,
      enquiryId: id,
      status: 'ready',
      requestId: randomUUID(),
      summary: 'Test',
      draft: 'Guten Tag, vielen Dank für Ihre Anfrage.',
    },
    overrideAccess: true,
  })
}

beforeAll(async () => {
  payload = await getPayload({ config })
  customer = await payload.create({
    collection: 'customers',
    data: {
      email: `drafts-customer-${stamp}@example.test`,
      password: `Drafts password ${stamp}!`,
      firstName: 'Test',
      lastName: 'Customer',
      businessConfirmedAt: new Date().toISOString(),
      _verified: true,
    },
  })
  admin = await payload.create({
    collection: 'users',
    data: {
      email: `drafts-admin-${stamp}@example.test`,
      password: `Drafts admin password ${stamp}!`,
      firstName: 'Test',
      lastName: 'Admin',
    },
  })
})

afterAll(async () => {
  await payload.delete({ collection: 'quote-requests', where: { customer: { equals: customer.id } }, ...system })
  await payload.delete({ collection: 'customers', id: customer.id, overrideAccess: true })
  await payload.delete({ collection: 'users', id: admin.id, overrideAccess: true })
  await payload.delete({
    collection: 'form-submissions',
    where: { email: { equals: `drafts-${stamp}@example.test` } },
    overrideAccess: true,
  })
})

describe('enquiry drafts access', () => {
  it('admin can read drafts', async () => {
    const quote = await createQuote()
    const draft = await createDraft('quote-requests', quote.id)
    const found = await payload.findByID({
      collection: 'enquiry-drafts',
      id: draft.id,
      user: asAdmin(admin),
      overrideAccess: false,
    })
    expect(found.draft).toBe(draft.draft)
  })

  it('customer who owns the quote request cannot read its draft', async () => {
    const quote = await createQuote()
    await createDraft('quote-requests', quote.id)
    await expect(
      payload.find({
        collection: 'enquiry-drafts',
        where: { enquiryId: { equals: quote.id } },
        user: asCustomer(customer),
        overrideAccess: false,
      }),
    ).rejects.toThrow()
    await expect(
      payload.find({ collection: 'enquiry-drafts', overrideAccess: false }),
    ).rejects.toThrow()
  })

  it('admin cannot create or update drafts through the API', async () => {
    const quote = await createQuote()
    const draft = await createDraft('quote-requests', quote.id)
    await expect(
      payload.update({
        collection: 'enquiry-drafts',
        id: draft.id,
        data: { draft: 'Changed' },
        user: asAdmin(admin),
        overrideAccess: false,
      }),
    ).rejects.toThrow()
    await expect(
      payload.create({
        collection: 'enquiry-drafts',
        data: { enquiryCollection: 'quote-requests', enquiryId: 1, status: 'pending', requestId: 'x' },
        user: asAdmin(admin),
        overrideAccess: false,
      }),
    ).rejects.toThrow()
  })

  it('allows only one draft per enquiry', async () => {
    const quote = await createQuote()
    await createDraft('quote-requests', quote.id)
    await expect(createDraft('quote-requests', quote.id)).rejects.toThrow()
  })

  it('deleting a form submission deletes its draft', async () => {
    const submission = await createSubmission()
    await createDraft('form-submissions', submission.id)
    await payload.delete({ collection: 'form-submissions', id: submission.id, overrideAccess: true })
    expect(await findEnquiryDraft(payload, 'form-submissions', submission.id)).toBeUndefined()
  })

  it('deleting a quote request deletes its draft', async () => {
    const quote = await createQuote()
    await createDraft('quote-requests', quote.id)
    await payload.delete({ collection: 'quote-requests', id: quote.id, ...system })
    expect(await findEnquiryDraft(payload, 'quote-requests', quote.id)).toBeUndefined()
  })
})
