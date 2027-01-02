// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { getPayload, handleEndpoints, type CollectionSlug, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import type { Customer, ShopSetting, User } from '@/payload-types'

/*
 * Attacks the REST API the way a visitor or a customer with their own token could: customer A
 * tries everything on customer B's records. Every request goes through Payload's real handlers.
 */

let payload: Payload
let admin: User
let customerA: Customer
let customerB: Customer
let unverified: Customer
let suspended: Customer
let previousSettings: ShopSetting
const stamp = randomUUID().slice(0, 8)
const password = `Isolation password ${stamp}!`
const system = { overrideAccess: true, context: { shopSystem: true } } as const

/** Customer B's records, by collection. */
const foreign = {} as Record<(typeof privateCollections)[number], number>
const privateCollections = [
  'customers',
  'orders',
  'bills',
  'invoices',
  'quote-requests',
  'customer-messages',
  'maintenance-enrollments',
  'product-subscriptions',
  'enquiry-drafts',
  'form-submissions',
] as const
/** Never readable by any customer, not even their own row. */
const adminOnly = [
  'users',
  'enquiry-drafts',
  'form-submissions',
  'discount-codes',
  'trial-codes',
  'maintenance-plans',
  'stripe-events',
] as const

const tokens: Record<'A' | 'B' | 'unverified' | 'suspended' | 'ungranted' | 'admin', string> = {
  A: '',
  B: '',
  unverified: '',
  suspended: '',
  ungranted: '',
  admin: '',
}

const secretNote = `isolation-secret-${stamp}`

const customerData = (label: string) => ({
  email: `isolation-${label}-${stamp}@example.test`,
  password,
  firstName: 'Test',
  lastName: `Customer ${label}`,
  businessConfirmedAt: new Date().toISOString(),
  adminNotes: secretNote,
  _verified: true,
})

async function rest(
  method: string,
  path: string,
  token?: string,
  body?: unknown,
  extra: Record<string, string> = {},
) {
  const headers = new Headers(extra)
  if (token) headers.set('Authorization', `JWT ${token}`)
  if (body !== undefined && !headers.has('Content-Type'))
    headers.set('Content-Type', 'application/json')
  const response = await handleEndpoints({
    config,
    request: new Request(`http://localhost:3000/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    }),
  })
  const text = await response.text()
  let json: Record<string, unknown> | null = null
  try {
    json = JSON.parse(text)
  } catch {
    // Not every answer has a JSON body.
  }
  return { status: response.status, headers: response.headers, text, json }
}

async function signIn(customer: Customer, granted = true) {
  const { token } = await payload.login({
    collection: 'customers',
    data: { email: customer.email, password },
    context: granted ? { customerWebsiteLogin: true } : {},
  })
  return token!
}

/** Everyone who must not reach customer B's records. */
const outsiders = () =>
  [
    ['a visitor', undefined],
    ['customer A', tokens.A],
    ['an unverified customer', tokens.unverified],
    ['a suspended customer', tokens.suspended],
    ['customer B without a website login', tokens.ungranted],
  ] as const

describe('REST API isolation', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    previousSettings = await payload.findGlobal({ slug: 'shop-settings' })
    await payload.updateGlobal({ slug: 'shop-settings', data: { vatRate: '19' } })
    const create = (label: string) =>
      payload.create({ collection: 'customers', data: customerData(label) })
    customerA = await create('a')
    customerB = await create('b')
    unverified = await create('unverified')
    suspended = await create('suspended')
    admin = await payload.create({
      collection: 'users',
      data: {
        email: `isolation-admin-${stamp}@example.test`,
        password,
        firstName: 'Shop',
        lastName: 'Admin',
      },
    })

    foreign.customers = customerB.id
    const customer = customerB.id
    foreign.orders = (
      await payload.create({
        collection: 'orders',
        data: { customer, status: 'awaiting_payment', snapshot: { total: 10000 }, adminNotes: secretNote },
        ...system,
      })
    ).id
    foreign['quote-requests'] = (
      await payload.create({
        collection: 'quote-requests',
        data: {
          customer,
          status: 'new',
          projectStatus: 'quote_only',
          serviceTitle: 'Website',
          description: `Vertrauliche Anfrage ${secretNote} mit genug Text.`,
          adminNotes: secretNote,
        },
        ...system,
      })
    ).id
    foreign.bills = (
      await payload.create({
        collection: 'bills',
        data: {
          customer,
          quoteRequest: foreign['quote-requests'],
          status: 'sent',
          vatMode: 'standard',
          title: `Bill ${secretNote}`,
          lines: [{ title: 'Setup', pricing: 'fixed', amount: 1000 }],
        },
        ...system,
      })
    ).id
    foreign.invoices = (
      await payload.create({
        collection: 'invoices',
        data: {
          number: `TEST-ISO-${stamp}`,
          kind: 'invoice',
          testMode: true,
          customer,
          order: foreign.orders,
          paymentKey: `test:iso:${stamp}`,
          issuedAt: new Date().toISOString(),
          paidAt: new Date().toISOString(),
          paymentMethod: 'stripe',
          locale: 'de',
          data: { version: 1, note: secretNote },
          amount: 10000,
        },
        ...system,
      })
    ).id
    foreign['customer-messages'] = (
      await payload.create({
        collection: 'customer-messages',
        data: { customer, status: 'sent', locale: 'de', subject: secretNote, body: secretNote },
        overrideAccess: true,
      })
    ).id
    foreign['maintenance-enrollments'] = (
      await payload.create({
        collection: 'maintenance-enrollments',
        data: {
          customer,
          source: 'assigned',
          offerStatus: 'sent',
          title: secretNote,
          monthlyNet: 5000,
          vatRate: 19,
        },
        overrideAccess: true,
        context: { maintenanceSystem: true },
      })
    ).id
    foreign['product-subscriptions'] = (
      await payload.create({
        collection: 'product-subscriptions',
        data: { customer, title: secretNote, packageName: secretNote, monthlyNet: 1000, vatRate: 19 },
        overrideAccess: true,
        context: { maintenanceSystem: true },
      })
    ).id
    foreign['enquiry-drafts'] = (
      await payload.create({
        collection: 'enquiry-drafts',
        data: {
          enquiryCollection: 'quote-requests',
          enquiryId: foreign['quote-requests'],
          status: 'ready',
          requestId: randomUUID(),
          draft: secretNote,
        },
        overrideAccess: true,
      })
    ).id
    foreign['form-submissions'] = (
      await payload.create({
        collection: 'form-submissions',
        data: {
          name: 'Visitor',
          email: `isolation-visitor-${stamp}@example.test`,
          topic: 'project',
          message: `Hello ${secretNote}`,
          locale: 'de',
          status: 'new',
        },
        overrideAccess: true,
      })
    ).id

    tokens.A = await signIn(customerA)
    tokens.B = await signIn(customerB)
    tokens.ungranted = await signIn(customerB, false)
    tokens.unverified = await signIn(unverified)
    tokens.suspended = await signIn(suspended)
    // The state changes after the login, as for a stolen or old session.
    await payload.update({ collection: 'customers', id: unverified.id, data: { _verified: false } })
    await payload.update({ collection: 'customers', id: suspended.id, data: { suspended: true } })
    tokens.admin = (
      await payload.login({ collection: 'users', data: { email: admin.email, password } })
    ).token!
  })

  afterAll(async () => {
    const remove = (collection: CollectionSlug, id: number) =>
      payload.delete({ collection, id, ...system }).catch(() => undefined)
    await remove('customer-messages', foreign['customer-messages'])
    await remove('maintenance-enrollments', foreign['maintenance-enrollments'])
    await remove('product-subscriptions', foreign['product-subscriptions'])
    await remove('invoices', foreign.invoices)
    await remove('bills', foreign.bills)
    await remove('orders', foreign.orders)
    await remove('quote-requests', foreign['quote-requests'])
    await remove('form-submissions', foreign['form-submissions'])
    await payload.delete({
      collection: 'customers',
      where: { email: { like: `-${stamp}@example.test` } },
    })
    await payload.delete({ collection: 'users', id: admin.id })
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: { vatRate: previousSettings.vatRate },
    })
  })

  it('shows customer B their own records, so the denials below mean something', async () => {
    for (const collection of [
      'orders',
      'bills',
      'invoices',
      'quote-requests',
      'customer-messages',
      'maintenance-enrollments',
      'product-subscriptions',
    ] as const) {
      const own = await rest('GET', `/${collection}/${foreign[collection]}`, tokens.B)
      expect([collection, own.status]).toEqual([collection, 200])
    }
  })

  it('never returns a foreign record, a list entry, a count or a version', async () => {
    for (const [who, token] of outsiders())
      for (const collection of privateCollections) {
        const id = foreign[collection]
        for (const path of [
          `/${collection}/${id}`,
          `/${collection}/${id}?depth=10&draft=true&trash=true`,
          `/${collection}?where[id][equals]=${id}&limit=0&depth=10`,
          `/${collection}?where[or][0][id][equals]=${id}&where[or][1][id][exists]=true&limit=0`,
          `/${collection}/versions?where[parent][equals]=${id}&limit=0`,
        ]) {
          const answer = await rest('GET', path, token)
          // Admin notes on the customer's own account stay hidden, so the note never appears.
          expect([who, path, answer.text.includes(secretNote)]).toEqual([who, path, false])
          const docs = (answer.json?.docs ?? []) as { id: number }[]
          expect([who, path, docs.some((doc) => doc.id === id)]).toEqual([who, path, false])
          if (path.startsWith(`/${collection}/${id}`)) expect(answer.status).toBeGreaterThanOrEqual(403)
        }
        const count = await rest('GET', `/${collection}/count?where[id][equals]=${id}`, token)
        expect([who, collection, count.json?.totalDocs ?? 0]).toEqual([who, collection, 0])
      }
  })

  it('refuses every write on a foreign record', async () => {
    for (const [who, token] of outsiders())
      for (const collection of privateCollections) {
        const id = foreign[collection]
        const attempts = [
          ['PATCH', `/${collection}/${id}`, { adminNotes: 'taken over', status: 'cancelled' }],
          ['PATCH', `/${collection}?where[id][equals]=${id}`, { adminNotes: 'taken over' }],
          ['POST', `/${collection}/${id}/duplicate`, {}],
          ['DELETE', `/${collection}?where[id][equals]=${id}`, undefined],
          ['DELETE', `/${collection}/${id}`, undefined],
        ] as const
        for (const [method, path, body] of attempts) {
          const answer = await rest(method, path, token, body)
          const changed = (answer.json?.docs ?? []) as unknown[]
          expect([who, method, path, answer.status < 400 && changed.length > 0]).toEqual([
            who,
            method,
            path,
            false,
          ])
          if (!path.includes('?')) expect(answer.status).toBeGreaterThanOrEqual(400)
        }
      }
    for (const collection of privateCollections)
      expect(
        await payload.findByID({ collection, id: foreign[collection], disableErrors: true }),
      ).toBeTruthy()
  })

  it('refuses to create private records', async () => {
    for (const [who, token] of outsiders())
      for (const [collection, body] of [
        ['orders', { customer: customerA.id, snapshot: { total: 1 }, paymentStatus: 'paid' }],
        ['invoices', { customer: customerA.id, number: 'X', amount: 1 }],
        ['bills', { customer: customerA.id, title: 'X', lines: [] }],
        ['customer-messages', { customer: customerB.id, subject: 'X', body: 'X', status: 'sent' }],
        ['quote-requests', { customer: customerB.id, description: 'x'.repeat(30) }],
        ['maintenance-enrollments', { customer: customerA.id, monthlyNet: 1, title: 'X' }],
        ['product-subscriptions', { customer: customerA.id, monthlyNet: 1, title: 'X', packageName: 'X' }],
        ['trial-codes', { code: 'FREE', months: 12 }],
        ['form-submissions', { name: 'X', email: 'x@example.test', message: 'x'.repeat(20) }],
        ['enquiry-drafts', { enquiryCollection: 'quote-requests', enquiryId: 1 }],
        ['discount-codes', { code: 'FREE', percent: 50 }],
        ['stripe-events', { eventId: 'evt_forged', type: 'x' }],
        ['users', { email: `forged-${stamp}@example.test`, password, firstName: 'X', lastName: 'Y' }],
        ['media', { alt: 'x' }],
        ['customers', customerData(`forged-${randomUUID().slice(0, 6)}`)],
      ] as const) {
        const answer = await rest('POST', `/${collection}`, token, body)
        expect([who, collection, answer.status]).toEqual([who, collection, 403])
      }
  })

  it('keeps admin-only collections closed to customers', async () => {
    for (const collection of adminOnly)
      expect([collection, (await rest('GET', `/${collection}?limit=0`, tokens.A)).status]).toEqual([
        collection,
        403,
      ])
  })

  it('does not let filters or sorting reveal admin-only fields', async () => {
    // B asks about their own records: the answer must not depend on the hidden value.
    for (const path of [
      `/orders?where[adminNotes][like]=${secretNote}`,
      `/quote-requests?where[adminNotes][like]=${secretNote}`,
      `/customers?where[adminNotes][like]=${secretNote}`,
      `/customers?where[suspended][equals]=false`,
      `/customers?where[hash][exists]=true`,
      `/customers?where[salt][exists]=true`,
      `/orders?where[customer.adminNotes][like]=${secretNote}`,
      `/orders?where[customer.hash][exists]=true`,
      `/orders?where[and][0][customer.adminNotes][like]=${secretNote}`,
    ]) {
      const answer = await rest('GET', path, tokens.B)
      expect([path, ((answer.json?.docs ?? []) as unknown[]).length]).toEqual([path, 0])
    }
  })

  it('ignores every protected field a customer submits for their own account', async () => {
    const protectedFields = {
      id: customerB.id,
      email: `isolation-changed-${stamp}@example.test`,
      password: 'Changed without the current one 1!',
      _verified: false,
      suspended: true,
      stripeCustomerId: 'cus_forged',
      adminNotes: 'forged',
      businessConfirmedAt: null,
      loginAttempts: 99,
      lockUntil: '2099-01-01T00:00:00.000Z',
      resetPasswordToken: 'a'.repeat(40),
      sessions: [],
      collection: 'users',
      roles: ['admin'],
    }
    const answer = await rest('PATCH', `/customers/${customerA.id}`, tokens.A, protectedFields)
    expect(answer.status).toBe(200)
    const stored = await payload.findByID({
      collection: 'customers',
      id: customerA.id,
      showHiddenFields: true,
    })
    expect(stored).toMatchObject({
      email: customerA.email,
      _verified: true,
      suspended: false,
      adminNotes: secretNote,
      businessConfirmedAt: customerA.businessConfirmedAt,
    })
    expect(stored.stripeCustomerId ?? null).toBeNull()
    expect(stored.resetPasswordToken ?? null).toBeNull()
    // The password and the session still work.
    expect((await rest('GET', `/customers/${customerA.id}`, tokens.A)).status).toBe(200)
    await expect(signIn(customerA)).resolves.toBeTruthy()
  })

  it('serves none of Payload’s own login routes for customers', async () => {
    for (const path of [
      '/login',
      '/logout',
      '/first-register',
      '/refresh-token',
      '/forgot-password',
      '/reset-password',
      '/verify/abc',
      '/login/',
    ]) {
      const answer = await rest('POST', `/customers${path}`, undefined, {
        email: customerA.email,
        password,
      })
      expect([path, answer.status]).toEqual([path, 404])
      expect(answer.headers.get('set-cookie')).toBeNull()
    }
  })

  it('never unlocks an account for a visitor or a customer', async () => {
    for (const [who, token] of outsiders())
      for (const [collection, email] of [
        ['users', admin.email],
        ['customers', customerB.email],
      ]) {
        const answer = await rest('POST', `/${collection}/unlock`, token, { email })
        expect([who, collection, answer.status]).toEqual([who, collection, 403])
      }
  })

  it('refuses the CMS actions to customers and visitors', async () => {
    for (const [who, token] of outsiders())
      for (const path of [
        `/orders/${foreign.orders}/manage-maintenance/cancel`,
        `/orders/${foreign.orders}/manage-maintenance/replacement`,
        `/maintenance-enrollments/${foreign['maintenance-enrollments']}/manage-maintenance/cancel`,
        `/product-subscriptions/${foreign['product-subscriptions']}/manage-maintenance/cancel`,
        `/product-subscriptions/${foreign['product-subscriptions']}/ready`,
        `/form-submissions/${foreign['form-submissions']}/reply/email`,
        `/customer-messages/${foreign['customer-messages']}/email`,
        `/globals/shop-settings/create-missing-invoices`,
        `/enquiry-drafts/retry/quote-requests/${foreign['quote-requests']}`,
      ]) {
        const answer = await rest('POST', path, token, {})
        expect([who, path, answer.status]).toEqual([who, path, 403])
      }
  })

  it('keeps Payload’s internal collections closed to customers', async () => {
    const lock = {
      document: { relationTo: 'orders', value: foreign.orders },
      user: { relationTo: 'customers', value: customerA.id },
    }
    for (const [who, token] of outsiders()) {
      for (const slug of ['payload-locked-documents', 'payload-preferences']) {
        const list = await rest('GET', `/${slug}?limit=0`, token)
        expect([who, slug, list.status]).toEqual([who, slug, 403])
      }
      const created = await rest('POST', '/payload-locked-documents', token, lock)
      expect([who, created.status]).toEqual([who, 403])
      const preference = await rest('POST', '/payload-preferences/any', token, {
        value: { filler: 'x'.repeat(1000) },
      })
      expect([who, 'preferences', preference.status >= 400]).toEqual([who, 'preferences', true])
    }
    const { totalDocs } = await payload.count({
      collection: 'payload-preferences' as CollectionSlug,
      where: { 'user.relationTo': { equals: 'customers' } },
    })
    expect(totalDocs).toBe(0)
  })

  it('still lets the admin lock documents and keep preferences', async () => {
    const created = await rest('POST', '/payload-locked-documents', tokens.admin, {
      document: { relationTo: 'orders', value: foreign.orders },
      user: { relationTo: 'users', value: admin.id },
    })
    expect(created.status).toBe(201)
    const id = (created.json?.doc as { id: number }).id
    expect((await rest('DELETE', `/payload-locked-documents/${id}`, tokens.admin)).status).toBe(200)
    const saved = await rest('POST', '/payload-preferences/isolation-test', tokens.admin, {
      value: { open: true },
    })
    expect(saved.status).toBe(200)
    expect(
      (await rest('DELETE', '/payload-preferences/isolation-test', tokens.admin)).status,
    ).toBe(200)
  })

  it('hides drafts, versions and private shop settings from visitors and customers', async () => {
    for (const token of [undefined, tokens.A]) {
      for (const path of [
        '/guides/versions',
        '/services/versions',
        '/products/versions',
        '/globals/home/versions',
      ])
        expect([path, (await rest('GET', path, token)).status]).toEqual([path, 403])
      for (const path of [
        '/guides?draft=true',
        '/services?draft=true',
        '/products?draft=true',
        '/globals/home?draft=true',
      ])
        expect([path, (await rest('GET', path, token)).status]).toEqual([path, 403])
      const drafts = await rest('GET', '/services?where[_status][equals]=draft&limit=0', token)
      expect((drafts.json?.docs ?? []) as unknown[]).toHaveLength(0)
      const settings = await rest('GET', '/globals/shop-settings', token)
      expect(settings.json).not.toHaveProperty('invoice')
      expect(settings.json).not.toHaveProperty('orderNotificationEmail')
    }
  })

  it('sets explicit rules on every collection and global, never Payload’s "any signed-in user"', async () => {
    const asCustomer = {
      req: {
        user: { ...customerA, collection: 'customers' },
        payload,
        payloadAPI: 'REST',
        headers: new Headers(),
        context: {},
      },
    } as never
    for (const { config: collection } of Object.values(payload.collections)) {
      const { access, slug } = collection
      if (collection.versions) expect([slug, typeof access.readVersions]).toEqual([slug, 'function'])
      for (const operation of ['create', 'update', 'delete', 'readVersions', 'unlock'] as const) {
        const rule = access[operation]
        // Customers may update their own account; that needs a granted session, which this lacks.
        const allowed = rule ? await rule(asCustomer) : false
        // The migrations collection has no HTTP endpoints.
        if (collection.endpoints !== false)
          expect([slug, operation, allowed]).toEqual([slug, operation, false])
      }
    }
    for (const global of payload.globals.config) {
      expect([global.slug, await global.access.update(asCustomer)]).toEqual([global.slug, false])
      if (global.versions) expect(await global.access.readVersions?.(asCustomer)).toBe(false)
    }
  })
})
