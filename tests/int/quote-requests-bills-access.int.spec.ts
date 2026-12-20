// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import type { Bill, Customer, QuoteRequest, ShopSetting, User } from '@/payload-types'

let payload: Payload
let customerA: Customer
let customerB: Customer
let admin: User
let previousSettings: ShopSetting
const stamp = randomUUID().slice(0, 8)
const password = `Quote requests password ${stamp}!`
const bills: number[] = []
const requests: number[] = []
const extraCustomers: number[] = []

const asCustomer = (customer: Customer) => ({ ...customer, collection: 'customers' as const })
const asAdmin = (user: User) => ({ ...user, collection: 'users' as const })
const system = { overrideAccess: true, context: { shopSystem: true } } as const

const customerData = (label: string) => ({
  email: `quote-bills-${label}-${stamp}@example.test`,
  password,
  firstName: 'Test',
  lastName: 'Customer',
  businessConfirmedAt: new Date().toISOString(),
  // Business customers in another EU country need a VAT ID for reverse-charge bills.
  vatId: 'ATU12345678',
  _verified: true,
})

async function createCustomer(label: string) {
  const customer = await payload.create({ collection: 'customers', data: customerData(label) })
  extraCustomers.push(customer.id)
  return customer
}

async function createRequest(customer: Customer) {
  const request = await payload.create({
    collection: 'quote-requests',
    data: {
      customer: customer.id,
      status: 'new',
      projectStatus: 'quote_only',
      serviceTitle: 'Website',
      serviceSlug: 'websites',
      locale: 'de',
      answers: [
        {
          questionId: 'pages',
          question: 'Wie viele Seiten?',
          answerId: 'five',
          answer: 'Bis zu 5',
        },
      ],
      description: 'Wir brauchen eine neue Website für unser Restaurant in Köln.',
    },
    ...system,
  })
  requests.push(request.id)
  return request
}

// Fixtures follow the bill lifecycle: one valid fixed line (reverse charge, so the total is 1000;
// it can be sent only while the shop charges 19 %, set in beforeAll), sent when created, and
// cancelled only after being sent.
async function createBill(
  customer: Customer,
  status: Bill['status'],
  quoteRequest?: QuoteRequest,
): Promise<Bill> {
  const bill = await payload.create({
    collection: 'bills',
    data: {
      customer: customer.id,
      quoteRequest: quoteRequest?.id,
      status: status === 'cancelled' ? 'sent' : status,
      vatMode: 'reverse_charge',
      title: 'Website project',
      lines: [{ title: 'Website setup', pricing: 'fixed', amount: 1000 }],
      adminNotes: 'internal note',
    },
    ...system,
  })
  bills.push(bill.id)
  if (status !== 'cancelled') return bill
  return payload.update({ collection: 'bills', id: bill.id, data: { status }, ...system })
}

const ids = (docs: readonly (number | { id: number })[] | undefined) =>
  (docs ?? []).map((doc) => (typeof doc === 'number' ? doc : doc.id))

/** IDs the user may read; a denied read (403) reads nothing. */
async function readableIds(
  collection: 'bills' | 'quote-requests',
  user?: ReturnType<typeof asCustomer>,
) {
  try {
    const result = await payload.find({
      collection,
      user,
      overrideAccess: false,
      pagination: false,
    })
    return ids(result.docs)
  } catch (error) {
    if ((error as { status?: number }).status === 403) return []
    throw error
  }
}

async function websiteLogin(customer: Customer, grantSession = true) {
  const { token } = await payload.login({
    collection: 'customers',
    data: { email: customer.email, password },
    context: grantSession ? { customerWebsiteLogin: true } : {},
  })
  if (!token) throw new Error('No token')
  return token
}

/** A request to the Payload REST API, as the website's `/api` route handles it. */
async function rest(method: string, path: string, token?: string, body?: unknown) {
  const headers = new Headers()
  if (token) headers.set('Authorization', `JWT ${token}`)
  if (body !== undefined) headers.set('Content-Type', 'application/json')
  const response = await handleEndpoints({
    config,
    request: new Request(`http://localhost:3000/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  })
  return { status: response.status, json: await response.json().catch(() => null) }
}

describe('quote requests and bills access', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    previousSettings = await payload.findGlobal({ slug: 'shop-settings' })
    await payload.updateGlobal({ slug: 'shop-settings', data: { vatRate: '19' } })
    customerA = await payload.create({ collection: 'customers', data: customerData('a') })
    customerB = await payload.create({ collection: 'customers', data: customerData('b') })
    admin = await payload.create({
      collection: 'users',
      data: {
        email: `quote-bills-admin-${stamp}@example.test`,
        password: `Quote bills admin ${stamp}!`,
        firstName: 'Shop',
        lastName: 'Admin',
      },
    })
  })

  afterAll(async () => {
    // Sent bills are kept for 8 years; only the system may remove these fixtures.
    if (bills.length)
      await payload.delete({ collection: 'bills', where: { id: { in: bills } }, ...system })
    if (requests.length)
      await payload.delete({ collection: 'quote-requests', where: { id: { in: requests } } })
    await payload.delete({
      collection: 'customers',
      where: { id: { in: [customerA.id, customerB.id, ...extraCustomers] } },
    })
    await payload.delete({ collection: 'users', id: admin.id })
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: { vatRate: previousSettings.vatRate },
    })
  })

  it('assigns A-<year>-<0000> and Z-<year>-<0000> numbers', async () => {
    const request = await createRequest(customerA)
    const bill = await createBill(customerA, 'draft', request)
    const year = (createdAt: string) => new Date(createdAt).getFullYear()
    expect(request.number).toBe(
      `A-${year(request.createdAt)}-${String(request.id).padStart(4, '0')}`,
    )
    expect(bill.number).toBe(`Z-${year(bill.createdAt)}-${String(bill.id).padStart(4, '0')}`)
    const stored = await payload.findByID({ collection: 'bills', id: bill.id })
    expect(stored.number).toBe(bill.number)
  })

  it('a customer reads only their own quote requests', async () => {
    const own = await createRequest(customerA)
    const other = await createRequest(customerB)
    const visible = await readableIds('quote-requests', asCustomer(customerA))
    expect(visible).toContain(own.id)
    expect(visible).not.toContain(other.id)
    const read = await payload.findByID({
      collection: 'quote-requests',
      id: own.id,
      user: asCustomer(customerA),
      overrideAccess: false,
    })
    expect(read.description).toBe(own.description)
    await expect(
      payload.findByID({
        collection: 'quote-requests',
        id: other.id,
        user: asCustomer(customerA),
        overrideAccess: false,
      }),
    ).rejects.toThrow()
  })

  it('a customer never sees draft bills', async () => {
    const draft = await createBill(customerA, 'draft')
    const sent = await createBill(customerA, 'sent')
    const cancelled = await createBill(customerA, 'cancelled')
    const othersSent = await createBill(customerB, 'sent')
    const user = asCustomer(customerA)
    await expect(
      payload.findByID({ collection: 'bills', id: draft.id, user, overrideAccess: false }),
    ).rejects.toThrow()
    await expect(
      payload.findByID({ collection: 'bills', id: othersSent.id, user, overrideAccess: false }),
    ).rejects.toThrow()
    const visible = await readableIds('bills', user)
    expect(visible).toEqual(expect.arrayContaining([sent.id, cancelled.id]))
    expect(visible).not.toContain(draft.id)
    expect(visible).not.toContain(othersSent.id)
    const read = await payload.findByID({
      collection: 'bills',
      id: sent.id,
      user,
      overrideAccess: false,
    })
    expect(read.total).toBe(1000)
  })

  it("a draft bill does not appear in the request's join for the customer", async () => {
    const request = await createRequest(customerA)
    const draft = await createBill(customerA, 'draft', request)
    const sent = await createBill(customerA, 'sent', request)
    const forCustomer = await payload.findByID({
      collection: 'quote-requests',
      id: request.id,
      depth: 1,
      user: asCustomer(customerA),
      overrideAccess: false,
    })
    expect(ids(forCustomer.bills?.docs)).toEqual([sent.id])
    const forAdmin = await payload.findByID({
      collection: 'quote-requests',
      id: request.id,
      depth: 1,
      user: asAdmin(admin),
      overrideAccess: false,
    })
    expect(ids(forAdmin.bills?.docs).sort()).toEqual([draft.id, sent.id].sort())
  })

  it('customers cannot read bill versions', async () => {
    const sent = await createBill(customerA, 'sent')
    await expect(
      payload.findVersions({
        collection: 'bills',
        where: { parent: { equals: sent.id } },
        user: asCustomer(customerA),
        overrideAccess: false,
      }),
    ).rejects.toThrow()
    const adminView = await payload.findVersions({
      collection: 'bills',
      where: { parent: { equals: sent.id } },
      user: asAdmin(admin),
      overrideAccess: false,
    })
    expect(adminView.totalDocs).toBeGreaterThan(0)
  })

  it('customers cannot create, update or delete requests or bills', async () => {
    const request = await createRequest(customerA)
    const bill = await createBill(customerA, 'sent', request)
    const user = asCustomer(customerA)
    const denied = { user, overrideAccess: false } as const
    await expect(
      payload.create({
        collection: 'quote-requests',
        data: {
          customer: customerA.id,
          status: 'new',
          projectStatus: 'quote_only',
          description: 'A request written by the customer directly.',
        },
        ...denied,
      }),
    ).rejects.toThrow()
    await expect(
      payload.update({
        collection: 'quote-requests',
        id: request.id,
        data: { status: 'declined' },
        ...denied,
      }),
    ).rejects.toThrow()
    await expect(
      payload.delete({ collection: 'quote-requests', id: request.id, ...denied }),
    ).rejects.toThrow()
    await expect(
      payload.create({
        collection: 'bills',
        data: {
          customer: customerA.id,
          status: 'draft',
          vatMode: 'shop',
          title: 'Forged',
          lines: [{ title: 'Forged', pricing: 'fixed', amount: 1, lineTotal: 1 }],
        },
        ...denied,
      }),
    ).rejects.toThrow()
    await expect(
      payload.update({ collection: 'bills', id: bill.id, data: { total: 1 }, ...denied }),
    ).rejects.toThrow()
    await expect(payload.delete({ collection: 'bills', id: bill.id, ...denied })).rejects.toThrow()

    const storedRequest = await payload.findByID({ collection: 'quote-requests', id: request.id })
    expect(storedRequest.status).toBe('new')
    const storedBill = await payload.findByID({ collection: 'bills', id: bill.id })
    expect(storedBill.total).toBe(1000)
  })

  it('anonymous visitors, unverified and suspended customers read nothing', async () => {
    await createRequest(customerA)
    await createBill(customerA, 'sent')
    for (const collection of ['quote-requests', 'bills'] as const) {
      expect(await readableIds(collection)).toEqual([])
      expect(await readableIds(collection, { ...asCustomer(customerA), _verified: false })).toEqual(
        [],
      )
      expect(await readableIds(collection, { ...asCustomer(customerA), suspended: true })).toEqual(
        [],
      )
    }
  })

  it('a bill line needs valid hours and the price for its pricing', async () => {
    const withLine = async (line: Bill['lines'][number]) => {
      const bill = await payload.create({
        collection: 'bills',
        data: {
          customer: customerA.id,
          status: 'draft',
          vatMode: 'shop',
          title: 'Work',
          lines: [line],
        },
        ...system,
      })
      bills.push(bill.id)
      return bill
    }
    const hourly = (hours: number | null, hourlyRate: number | null = 8000) =>
      ({ title: 'Maintenance', pricing: 'hourly', hours, hourlyRate }) as const
    for (const hours of [null, 0, -1, 1000.5, 1.255])
      await expect(withLine(hourly(hours))).rejects.toThrow(/Hours/)
    await expect(withLine(hourly(2, null))).rejects.toThrow(/Hourly rate/)
    await expect(withLine({ title: 'Setup', pricing: 'fixed', amount: null })).rejects.toThrow(
      /Amount/,
    )
    for (const hours of [0.25, 1.1, 3.5, 1000])
      await expect(withLine(hourly(hours))).resolves.toBeTruthy()
    // Fields of the other pricing are not required.
    await expect(
      withLine({ title: 'Setup', pricing: 'fixed', amount: 20000 }),
    ).resolves.toBeTruthy()
  })

  it('the admin reads everything', async () => {
    const draft = await createBill(customerB, 'draft')
    const request = await createRequest(customerB)
    const user = asAdmin(admin)
    const found = await payload.find({
      collection: 'bills',
      where: { id: { equals: draft.id } },
      user,
      overrideAccess: false,
    })
    expect(ids(found.docs)).toEqual([draft.id])
    expect(found.docs[0].adminNotes).toBe('internal note')
    const read = await payload.findByID({
      collection: 'quote-requests',
      id: request.id,
      user,
      overrideAccess: false,
    })
    expect(read.id).toBe(request.id)
  })

  it('adminNotes is hidden from the customer', async () => {
    const sent = await createBill(customerA, 'sent')
    const request = await createRequest(customerA)
    await payload.update({
      collection: 'quote-requests',
      id: request.id,
      data: { adminNotes: 'internal note' },
      ...system,
    })
    const user = asCustomer(customerA)
    const bill = await payload.findByID({
      collection: 'bills',
      id: sent.id,
      user,
      overrideAccess: false,
    })
    expect(bill.title).toBe('Website project')
    expect(bill.adminNotes).toBeUndefined()
    const ownRequest = await payload.findByID({
      collection: 'quote-requests',
      id: request.id,
      user,
      overrideAccess: false,
    })
    expect(ownRequest.adminNotes).toBeUndefined()
  })

  it('a customer with a sent bill cannot be deleted', async () => {
    // A cancelled bill was sent too, so it keeps the customer as well.
    for (const status of ['sent', 'cancelled'] as const) {
      const customer = await createCustomer(status)
      const bill = await createBill(customer, status)
      await expect(payload.delete({ collection: 'customers', id: customer.id })).rejects.toThrow(
        /sent payment requests cannot be deleted/,
      )
      const stored = await payload.findByID({ collection: 'bills', id: bill.id, depth: 0 })
      expect(stored.customer).toBe(customer.id)
    }
  })

  it('deleting a customer removes their quote requests and draft bills', async () => {
    const customer = await createCustomer('throwaway')
    const request = await createRequest(customer)
    const draft = await createBill(customer, 'draft', request)
    await payload.delete({ collection: 'customers', id: customer.id })
    await expect(payload.findByID({ collection: 'customers', id: customer.id })).rejects.toThrow()
    await expect(
      payload.findByID({ collection: 'quote-requests', id: request.id }),
    ).rejects.toThrow()
    await expect(payload.findByID({ collection: 'bills', id: draft.id })).rejects.toThrow()
  })

  it('a quote request with a sent bill cannot be deleted; with only a draft it can', async () => {
    const user = asAdmin(admin)
    const asTheAdmin = { user, overrideAccess: false } as const
    // A cancelled bill was sent too, so it keeps its request as well.
    for (const status of ['sent', 'cancelled'] as const) {
      const request = await createRequest(customerA)
      const bill = await createBill(customerA, status, request)
      const refused = await payload
        .delete({ collection: 'quote-requests', id: request.id, ...asTheAdmin })
        .then(
          () => null,
          (error: { status?: number; message: string }) => error,
        )
      expect(refused?.status).toBe(400)
      expect(refused?.message).toBe(
        'This request is linked to a sent payment request and must be kept.',
      )
      expect((await payload.findByID({ collection: 'quote-requests', id: request.id })).id).toBe(
        request.id,
      )
      const stored = await payload.findByID({ collection: 'bills', id: bill.id, depth: 0 })
      expect(stored.quoteRequest).toBe(request.id)
    }

    // A draft is only unlinked.
    const request = await createRequest(customerA)
    const draft = await createBill(customerA, 'draft', request)
    await payload.delete({ collection: 'quote-requests', id: request.id, ...asTheAdmin })
    await expect(
      payload.findByID({ collection: 'quote-requests', id: request.id }),
    ).rejects.toThrow()
    const unlinked = await payload.findByID({ collection: 'bills', id: draft.id, depth: 0 })
    expect(unlinked.quoteRequest ?? null).toBeNull()

    // The system (customer deletion, test cleanup) may remove anything.
    const kept = await createRequest(customerA)
    const sent = await createBill(customerA, 'sent', kept)
    await payload.delete({ collection: 'quote-requests', id: kept.id, ...system })
    await expect(payload.findByID({ collection: 'quote-requests', id: kept.id })).rejects.toThrow()
    expect((await payload.findByID({ collection: 'bills', id: sent.id })).status).toBe('sent')
  })

  it('deleting a customer keeps a draft that was moved to another customer', async () => {
    const first = await createCustomer('moved-from')
    const second = await createCustomer('moved-to')
    const draft = await createBill(first, 'draft')
    // Its older versions still name the first customer.
    await payload.update({
      collection: 'bills',
      id: draft.id,
      data: { customer: second.id },
      user: asAdmin(admin),
      overrideAccess: false,
    })
    await payload.delete({ collection: 'customers', id: first.id })
    await expect(payload.findByID({ collection: 'customers', id: first.id })).rejects.toThrow()

    const moved = await payload.findByID({ collection: 'bills', id: draft.id, depth: 0 })
    expect(moved).toMatchObject({ customer: second.id, status: 'draft', total: 1000 })
    // Only the snapshots of the first customer went; the current one stays.
    const versions = await payload.findVersions({
      collection: 'bills',
      where: { parent: { equals: draft.id } },
      depth: 0,
      limit: 100,
    })
    expect(versions.totalDocs).toBeGreaterThan(0)
    for (const { version } of versions.docs) expect(version.customer).toBe(second.id)
  })

  describe('through the REST API', () => {
    let token: string
    let request: QuoteRequest
    let draft: Bill
    let sent: Bill
    let othersSent: Bill
    let othersRequest: QuoteRequest
    let logLevel: string

    beforeAll(async () => {
      // The REST handler logs every refused request at info level; the refusals are expected here.
      logLevel = payload.logger.level
      payload.logger.level = 'warn'
      token = await websiteLogin(customerA)
      request = await createRequest(customerA)
      draft = await createBill(customerA, 'draft', request)
      sent = await createBill(customerA, 'sent', request)
      othersRequest = await createRequest(customerB)
      othersSent = await createBill(customerB, 'sent', othersRequest)
    })

    afterAll(() => {
      payload.logger.level = logLevel
    })

    it('never returns a draft or another customer’s bill', async () => {
      expect((await rest('GET', `/bills/${draft.id}`, token)).status).not.toBe(200)
      expect((await rest('GET', `/bills/${othersSent.id}`, token)).status).not.toBe(200)
      const own = await rest('GET', `/bills/${sent.id}`, token)
      expect(own.status).toBe(200)
      expect(own.json.adminNotes).toBeUndefined()
      const list = await rest('GET', '/bills?limit=100', token)
      expect(list.status).toBe(200)
      const listed = ids(list.json.docs)
      expect(listed).toContain(sent.id)
      expect(listed).not.toContain(draft.id)
      expect(listed).not.toContain(othersSent.id)
    })

    it('hides draft bills in the request join', async () => {
      const own = await rest('GET', `/quote-requests/${request.id}?depth=1`, token)
      expect(own.status).toBe(200)
      expect(ids(own.json.bills.docs)).toEqual([sent.id])
      expect((await rest('GET', `/quote-requests/${othersRequest.id}`, token)).status).not.toBe(200)
    })

    it('denies bill versions', async () => {
      const versions = await payload.findVersions({
        collection: 'bills',
        where: { parent: { equals: sent.id } },
        limit: 1,
      })
      const versionId = versions.docs[0].id
      expect(
        (await rest('GET', `/bills/versions?where[parent][equals]=${sent.id}`, token)).status,
      ).toBe(403)
      expect((await rest('GET', `/bills/versions/${versionId}`, token)).status).toBe(403)
    })

    it('denies create, update and delete', async () => {
      const writes = [
        () =>
          rest('POST', '/quote-requests', token, {
            customer: customerA.id,
            description: 'A request written by the customer directly.',
          }),
        () => rest('PATCH', `/quote-requests/${request.id}`, token, { status: 'declined' }),
        () => rest('DELETE', `/quote-requests/${request.id}`, token),
        () =>
          rest('POST', '/bills', token, {
            customer: customerA.id,
            title: 'Forged',
            lines: [{ title: 'Forged', pricing: 'fixed', amount: 1, lineTotal: 1 }],
          }),
        () => rest('PATCH', `/bills/${sent.id}`, token, { total: 1 }),
        () => rest('DELETE', `/bills/${sent.id}`, token),
      ]
      for (const write of writes) expect((await write()).status).toBe(403)
      const stored = await payload.findByID({ collection: 'bills', id: sent.id })
      expect(stored.total).toBe(1000)
    })

    it('/customers/me returns only the customer’s own record', async () => {
      const me = await rest('GET', '/customers/me', token)
      expect(me.status).toBe(200)
      expect(me.json.user.id).toBe(customerA.id)
      expect(me.json.user.adminNotes).toBeUndefined()
      expect(me.json.user.bills).toBeUndefined()
    })

    it('a token without a website session grant reads nothing', async () => {
      const ungranted = await websiteLogin(customerA, false)
      expect((await rest('GET', `/bills/${sent.id}`, ungranted)).status).not.toBe(200)
      expect((await rest('GET', `/quote-requests/${request.id}`, ungranted)).status).not.toBe(200)
    })

    it('anonymous requests read nothing', async () => {
      expect((await rest('GET', '/bills')).status).toBe(403)
      expect((await rest('GET', '/quote-requests')).status).toBe(403)
      expect((await rest('GET', `/bills/${sent.id}`)).status).not.toBe(200)
    })
  })
})
