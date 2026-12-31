// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { sql } from '@payloadcms/db-postgres'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { decryptFor, encryptFor } from '@/lib/customer-auth/totp'
import { removeSecondFactors } from '@/lib/incident'
import { eraseCustomerData, exportCustomerData } from '@/lib/privacy/customer-data'
import type { Customer } from '@/payload-types'

let payload: Payload
const stamp = randomUUID().slice(0, 8)
const password = `Privacy password ${stamp}!`
const system = { overrideAccess: true, context: { shopSystem: true } } as const
const address = (label: string) => `privacy-${label}-${stamp}@example.test`

const person = (label: string): Promise<Customer> =>
  payload.create({
    collection: 'customers',
    data: {
      email: address(label),
      password,
      firstName: 'Test',
      lastName: 'Privacy',
      phone: '+49 221 000000',
      businessConfirmedAt: new Date().toISOString(),
      _verified: true,
    },
  })
const order = (customer: number) =>
  payload.create({
    collection: 'orders',
    data: { customer, status: 'awaiting_payment', snapshot: { total: 100 } },
    ...system,
  })
const quote = (customer: number) =>
  payload.create({
    collection: 'quote-requests',
    data: { customer, status: 'new', projectStatus: 'quote_only', description: `Anfrage ${stamp} mit genug Text.` },
    ...system,
  })
const enquiry = (label: string) =>
  payload.create({
    collection: 'form-submissions',
    data: { name: 'Test', email: address(label), topic: 'other', message: `Enquiry of ${label}`, locale: 'de', status: 'new' },
  })
const login = (label: string) =>
  payload.login({
    collection: 'customers',
    data: { email: address(label), password },
    context: { customerWebsiteLogin: true },
  })

describe('customer data and emergencies', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })
  afterAll(async () => {
    const mine = { 'customer.email': { like: `-${stamp}@example.test` } }
    await payload.delete({ collection: 'orders', where: mine, ...system })
    for (const collection of ['form-submissions', 'customers'] as const)
      await payload.delete({ collection, where: { email: { like: `-${stamp}@example.test` } } })
  })

  it('exports everything about one person, nothing about others and no login secrets', async () => {
    const [ada, bob] = [await person('ada'), await person('bob')]
    await login('ada')
    for (const who of [ada, bob]) {
      await order(who.id)
      await quote(who.id)
    }
    await enquiry('ada')
    await enquiry('bob')
    const data = await exportCustomerData(payload, ` ${address('ada').toUpperCase()} `)
    expect(data.account).toMatchObject({ id: ada.id, email: address('ada'), phone: '+49 221 000000' })
    expect(data).toMatchObject({
      orders: [{ customer: ada.id }],
      'quote-requests': [{ customer: ada.id }],
      'form-submissions': [{ message: 'Enquiry of ada' }],
    })
    const text = JSON.stringify(data)
    expect(text).not.toContain(address('bob'))
    for (const secret of ['"hash"', '"salt"', '"sessions"', '"resetPasswordToken"', '"_verificationToken"'])
      expect(text).not.toContain(secret)
    expect(await exportCustomerData(payload, address('nobody'))).toMatchObject({ account: null, orders: [] })
  })

  it('erases an account without orders completely', async () => {
    const carl = await person('carl')
    await login('carl')
    const request = await quote(carl.id)
    const contact = await enquiry('carl')
    await payload.create({
      collection: 'enquiry-drafts',
      data: { enquiryCollection: 'form-submissions', enquiryId: contact.id, status: 'ready', requestId: randomUUID(), draft: 'x' },
    })
    expect(await eraseCustomerData(payload, address('carl'))).toEqual({ enquiries: 1, account: 'deleted' })
    const { rows } = await payload.db.drizzle.execute<{ left: number }>(sql`
      SELECT (SELECT count(*) FROM customers WHERE id = ${carl.id})
        + (SELECT count(*) FROM customers_sessions WHERE _parent_id = ${carl.id})
        + (SELECT count(*) FROM rheino_auth.customer_session_grants WHERE customer_id = ${carl.id})
        + (SELECT count(*) FROM rheino_auth.customer_mfa WHERE customer_id = ${carl.id})
        + (SELECT count(*) FROM quote_requests WHERE id = ${request.id})
        + (SELECT count(*) FROM form_submissions WHERE id = ${contact.id})
        + (SELECT count(*) FROM enquiry_drafts WHERE enquiry_id = ${contact.id}
            AND enquiry_collection = 'form-submissions') AS left
    `)
    expect(Number(rows[0].left)).toBe(0)
  })

  it('keeps an account whose orders must be kept, and says why', async () => {
    const dora = await person('dora')
    await order(dora.id)
    await enquiry('dora')
    expect(await eraseCustomerData(payload, address('dora'))).toEqual({
      enquiries: 1,
      account: 'kept',
      reason: 'Customers with orders cannot be deleted. Orders must be kept for 8 years.',
    })
  })

  it('lets a customer in again after their unreadable authenticator was removed', async () => {
    const emil = await person('emil')
    // Encrypted with a PAYLOAD_SECRET that was replaced meanwhile.
    const old = encryptFor('the old secret', String(emil.id), 'JBSWY3DPEHPK3PXP')
    expect(() => decryptFor(payload.secret, String(emil.id), old)).toThrow()
    await payload.db.drizzle.execute(sql`
      INSERT INTO rheino_auth.customer_mfa (customer_id, secret, last_step) VALUES (${emil.id}, ${old}, 0)
      ON CONFLICT (customer_id) DO UPDATE SET secret = excluded.secret, last_step = 0
    `)
    await expect(login('emil')).rejects.toThrow()
    expect(await removeSecondFactors(payload, emil.id)).toEqual({ customers: 1, admins: 0 })
    expect((await login('emil')).token).toBeTruthy()
  })
})
