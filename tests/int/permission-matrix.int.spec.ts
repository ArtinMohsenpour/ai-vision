// @vitest-environment node
import { randomBytes, randomUUID } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { getPayload, handleEndpoints, type CollectionSlug, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

/*
 * Who may do what: every sensitive operation, tried by every kind of person against customer B's
 * records. `expected` below is the rule; the test runs the real server actions, routes and REST
 * endpoints and compares. docs/permission-matrix.md holds the result; after a deliberate change
 * write it again with WRITE_PERMISSION_MATRIX=1.
 */

const browser = vi.hoisted(() => ({
  headers: new Headers(),
  cookies: new Map<string, string>(),
}))
vi.mock('next/headers', () => ({
  headers: async () => browser.headers,
  cookies: async () => ({
    get: (name: string) =>
      browser.cookies.has(name) ? { name, value: browser.cookies.get(name) } : undefined,
    set: (name: string, value: string) => browser.cookies.set(name, value),
  }),
}))
// Each "browser" is a new request, so nothing may be remembered between two of them.
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  cache: (run: unknown) => run,
}))
vi.mock('next/cache', async (original) => ({
  ...(await original<typeof import('next/cache')>()),
  revalidatePath: () => undefined,
  revalidateTag: () => undefined,
}))
class Redirect extends Error {
  constructor(readonly to: string) {
    super(to)
  }
}
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Redirect(to)
  },
}))
vi.mock('@/lib/customer-auth/rate-limit', async (original) => ({
  ...(await original<typeof import('@/lib/customer-auth/rate-limit')>()),
  // Limits have their own tests; here a denial must come from the permission.
  allowAuthRequest: async () => true,
}))
vi.mock('@/lib/shop/stripe', async (original) => ({
  ...(await original<typeof import('@/lib/shop/stripe')>()),
  stripeGateway: () => ({
    ensureCustomer: async () => 'cus_matrix',
    createCheckoutSession: async (input: { expiresAt: number }) => ({
      id: `cs_matrix_${Math.random()}`,
      url: 'https://checkout.stripe.com/matrix',
      expiresAt: input.expiresAt,
    }),
    expireCheckoutSession: async () => undefined,
  }),
}))
vi.mock('@/lib/invoices/pdf/render', () => ({ renderInvoicePdf: async () => Buffer.from('%PDF-') }))

import { GET as downloadInvoice } from '@/app/(frontend)/api/invoice-pdf/[id]/route'
import { saveCustomerProfile, updateCustomerSecurity } from '@/lib/customer-auth/portal-actions'
import { payBalance, payBill, startCheckout } from '@/lib/shop/actions'
import { sendQuoteRequest } from '@/lib/shop/quote-actions'
import { loadBusinessStatistics } from '@/lib/statistics/business'
import { previewAdmin } from '@/lib/website/load-draft'
import config from '@/payload.config'
import type { Customer, Service, ShopSetting, User } from '@/payload-types'

const people = ['guest', 'customer A', 'customer B', 'unverified', 'suspended', 'admin'] as const
type Person = (typeof people)[number]
type Result = 'yes' | 'no'

let payload: Payload
let admin: User
let service: Service
let previous: ShopSetting
let invoices = ''
const tokens = {} as Record<Person, string | undefined>
const accounts = {} as Record<'customer A' | 'customer B' | 'unverified' | 'suspended', Customer>
const ids = {} as Record<string, number>
const stamp = randomUUID().slice(0, 8)
const password = `Matrix password ${stamp}!`
const site = 'http://localhost:3000'
const system = { overrideAccess: true, context: { shopSystem: true } } as const

/** Everything a person's browser sends: the website cookie, or the admin's cookie. */
function become(person: Person) {
  browser.cookies.clear()
  browser.headers = new Headers({ origin: site, 'sec-fetch-site': 'same-origin' })
  const token = tokens[person]
  if (!token) return
  if (person === 'admin') browser.headers.set('cookie', `payload-token=${token}`)
  else browser.cookies.set('rheino-customer', token)
}

async function rest(person: Person, method: string, route: string, body?: unknown) {
  const headers = new Headers({ origin: site, 'content-type': 'application/json' })
  if (tokens[person]) headers.set('authorization', `JWT ${tokens[person]}`)
  const response = await handleEndpoints({
    config,
    request: new Request(`${site}/api${route}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  })
  return response.status
}

const form = (fields: Record<string, string>) => {
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) data.set(key, value)
  return data
}

/** A server action succeeded when it returned no error, or sent the browser on to a next page. */
async function action(run: () => Promise<{ error?: string; message?: string }>): Promise<Result> {
  try {
    const result = await run()
    return result.error || (result.message && result.message !== 'profileSaved') ? 'no' : 'yes'
  } catch (error) {
    if (error instanceof Redirect) return /\/login(?:\?next|$)/.test(error.to) ? 'no' : 'yes'
    throw error
  }
}

const read = (collection: string) => async (person: Person) =>
  (await rest(person, 'GET', `/${collection}/${ids[collection]}`)) === 200 ? 'yes' : 'no'
const change = (collection: string, body: object) => async (person: Person) =>
  (await rest(person, 'PATCH', `/${collection}/${ids[collection]}`, body)) === 200 ? 'yes' : 'no'
const cms = (route: () => string, body: object = {}) => async (person: Person) => {
  become(person)
  // Any answer but "forbidden" means the person got past the check.
  return (await rest(person, 'POST', route(), body)) === 403 ? 'no' : 'yes'
}

const all = (result: Result) => Object.fromEntries(people.map((person) => [person, result]))
const only = (...allowed: Person[]) =>
  ({ ...all('no'), ...Object.fromEntries(allowed.map((person) => [person, 'yes'])) }) as Record<Person, Result>

const ownerAndAdmin = only('customer B', 'admin')
const adminOnly = only('admin')

const operations: [string, Record<Person, Result>, (person: Person) => Promise<Result>][] = [
  // Reading customer B's records
  ['Read B’s account', ownerAndAdmin, read('customers')],
  ['Read B’s order', ownerAndAdmin, read('orders')],
  ['Read B’s sent bill', ownerAndAdmin, read('bills')],
  ['Read B’s draft bill', adminOnly, async (person) =>
    (await rest(person, 'GET', `/bills/${ids.draftBill}`)) === 200 ? 'yes' : 'no'],
  ['Read B’s invoice', ownerAndAdmin, read('invoices')],
  ['Read B’s quote request', ownerAndAdmin, read('quote-requests')],
  ['Read B’s message', ownerAndAdmin, read('customer-messages')],
  ['Read B’s maintenance offer', ownerAndAdmin, read('maintenance-enrollments')],
  ['Read a contact enquiry', adminOnly, read('form-submissions')],
  ['Read an AI reply draft', adminOnly, read('enquiry-drafts')],
  ['Read B’s product subscription', ownerAndAdmin, read('product-subscriptions')],
  ['Read discount codes', adminOnly, read('discount-codes')],
  ['Read free-month codes', adminOnly, read('trial-codes')],
  ['Read the security log', adminOnly, async (person) =>
    (await rest(person, 'GET', '/security-events?limit=1')) === 200 ? 'yes' : 'no'],
  ['Read the off switches', adminOnly, async (person) =>
    (await rest(person, 'GET', '/globals/site-switches')) === 200 ? 'yes' : 'no'],
  ['Read an admin account', adminOnly, async (person) =>
    (await rest(person, 'GET', `/users/${admin.id}`)) === 200 ? 'yes' : 'no'],
  ['Download B’s invoice PDF', ownerAndAdmin, async (person) => {
    become(person)
    const response = await downloadInvoice(new Request(`${site}/api/invoice-pdf/x`), {
      params: Promise.resolve({ id: String(ids.invoices) }),
    })
    return response.status === 200 ? 'yes' : 'no'
  }],
  // Acting on customer B's records
  ['Pay B’s balance', only('customer B'), async (person) => {
    become(person)
    return action(() => payBalance('de', ids.orders, {}, new FormData()))
  }],
  ['Pay B’s bill', only('customer B'), async (person) => {
    become(person)
    return action(() => payBill('de', ids.bills, {}, form({ terms: 'accepted' })))
  }],
  ['Change B’s order', adminOnly, change('orders', { adminNotes: 'x' })],
  ['Change B’s bill', adminOnly, change('bills', { adminNotes: 'x' })],
  ['Change B’s quote request', adminOnly, change('quote-requests', { adminNotes: 'x' })],
  ['Change B’s invoice', only(), change('invoices', { amount: 1 })],
  ['Change B’s product subscription', adminOnly, change('product-subscriptions', { adminNotes: 'x' })],
  ['Suspend B', adminOnly, async (person) => {
    // Customers may save their own profile, so look at the result, not at the status.
    await rest(person, 'PATCH', `/customers/${ids.customers}`, { suspended: true })
    const stored = await payload.findByID({ collection: 'customers', id: ids.customers })
    if (!stored.suspended) return 'no'
    await payload.update({ collection: 'customers', id: ids.customers, data: { suspended: false } })
    tokens['customer B'] = await signIn(accounts['customer B'])
    return 'yes'
  }],
  ['Turn an off switch', adminOnly, async (person) =>
    (await rest(person, 'POST', '/globals/site-switches', { aiChat: true })) === 200 ? 'yes' : 'no'],
  ['Create an admin', adminOnly, async (person) => {
    const email = `matrix-new-${randomUUID().slice(0, 6)}-${stamp}@example.test`
    const status = await rest(person, 'POST', '/users', { email, password, firstName: 'New', lastName: 'Admin' })
    return status === 201 ? 'yes' : 'no'
  }],
  // CMS buttons
  ['Reply to an enquiry', adminOnly, cms(() => `/form-submissions/${ids['form-submissions']}/reply/external`)],
  ['Send a message email again', adminOnly, cms(() => `/customer-messages/${ids['customer-messages']}/email`)],
  ['Cancel B’s maintenance in the CMS', adminOnly, cms(() => `/orders/${ids.orders}/manage-maintenance/cancel`)],
  ['Cancel B’s product in the CMS', adminOnly, cms(() => `/product-subscriptions/${ids['product-subscriptions']}/manage-maintenance/cancel`)],
  ['Mark B’s product as ready', adminOnly, cms(() => `/product-subscriptions/${ids['product-subscriptions']}/ready`)],
  ['Create missing invoices', adminOnly, cms(() => '/globals/shop-settings/create-missing-invoices')],
  ['Ask for a new AI draft', adminOnly, cms(() => `/enquiry-drafts/retry/form-submissions/${ids['form-submissions']}`)],
  ['Remove an authenticator', adminOnly, cms(() => `/users/2147483000/reset-second-factor`)],
  ['See the statistics', adminOnly, async (person) => {
    const { user } = await payload.auth({ headers: authHeaders(person) })
    return loadBusinessStatistics(payload, user).then(() => 'yes' as const, () => 'no' as const)
  }],
  ['Open an unpublished preview', adminOnly, async (person) =>
    (await previewAdmin(authHeaders(person))) ? 'yes' : 'no'],
  // Own account: needs a verified, active customer
  ['Order a service', only('customer A', 'customer B'), async (person) => {
    become(person)
    return action(() => startCheckout('de', service.slug, {}, form({ terms: 'accepted' })))
  }],
  ['Send a quote request', only('customer A', 'customer B'), async (person) => {
    become(person)
    return action(() =>
      sendQuoteRequest('de', service.slug, {}, form({ description: `Anfrage von ${person} über die Website.` })),
    )
  }],
  ['Save the own profile', only('customer A', 'customer B'), async (person) => {
    become(person)
    return action(() =>
      saveCustomerProfile('de', {}, form({ firstName: 'Test', lastName: 'Matrix', country: 'DE' })),
    )
  }],
  ['Start two-step verification', only('customer A', 'customer B'), async (person) => {
    become(person)
    return action(() => updateCustomerSecurity('start', 'de', {}, form({ currentPassword: password })))
  }],
]

const authHeaders = (person: Person) =>
  new Headers(tokens[person] ? { authorization: `JWT ${tokens[person]}` } : {})

async function signIn(customer: Customer) {
  const { token } = await payload.login({
    collection: 'customers',
    data: { email: customer.email, password },
    context: { customerWebsiteLogin: true },
  })
  return token!
}

describe('permission matrix', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    invoices = await mkdtemp(path.join(tmpdir(), 'rheino-matrix-'))
    vi.stubEnv('INVOICE_DIR', invoices)
    vi.stubEnv('N8N_ENQUIRY_WEBHOOK_URL', '')
    previous = await payload.findGlobal({ slug: 'shop-settings' })
    await payload.updateGlobal({ slug: 'shop-settings', data: { orderingEnabled: true, vatRate: '19' } })
    for (const label of ['customer A', 'customer B', 'unverified', 'suspended'] as const)
      accounts[label] = await payload.create({
        collection: 'customers',
        data: {
          email: `matrix-${label.replace(' ', '-').toLowerCase()}-${stamp}@example.test`,
          password,
          firstName: 'Test',
          lastName: 'Matrix',
          businessConfirmedAt: new Date().toISOString(),
          _verified: true,
        },
      })
    admin = await payload.create({
      collection: 'users',
      data: { email: `matrix-admin-${stamp}@example.test`, password, firstName: 'Test', lastName: 'Admin' },
    })
    service = await payload.create({
      collection: 'services',
      data: {
        slug: `matrix-${stamp}`,
        sortOrder: 960,
        title: 'Matrix test',
        summary: 'Test service.',
        ordering: { mode: 'order', baseName: 'Base', basePrice: 20000, baseDays: 5 },
        _status: 'published',
      },
    })
    const customer = accounts['customer B'].id
    const now = new Date().toISOString()
    ids.customers = customer
    const order = await payload.create({
      collection: 'orders',
      data: {
        customer,
        locale: 'de',
        status: 'awaiting_payment',
        snapshot: { serviceTitle: 'Test', total: 10000, vatRate: 19, subtotal: 8403, vat: 1597, depositPercent: 30, depositNet: 2521 },
        payments: [{ kind: 'deposit', status: 'paid', amount: 3000, refunded: 0, checkoutSessionId: `cs_matrix_${stamp}` }],
      },
      ...system,
    })
    ids.orders = order.id
    await payload.update({ collection: 'orders', id: order.id, data: { balanceRequested: true } })
    const bill = (status: 'draft' | 'sent') =>
      payload.create({
        collection: 'bills',
        data: { customer, status, vatMode: 'standard', title: 'Test', lines: [{ title: 'Work', pricing: 'fixed', amount: 5000 }] },
        ...system,
      })
    ids.bills = (await bill('sent')).id
    ids.draftBill = (await bill('draft')).id
    ids.invoices = (
      await payload.create({
        collection: 'invoices',
        data: {
          number: `TEST-MATRIX-${stamp}`, kind: 'invoice', testMode: true, customer, order: order.id,
          paymentKey: `test:matrix:${stamp}`, issuedAt: now, paidAt: now, paymentMethod: 'stripe',
          locale: 'de', data: { version: 1 }, amount: 3000,
        },
        ...system,
      })
    ).id
    ids['quote-requests'] = (
      await payload.create({
        collection: 'quote-requests',
        data: { customer, status: 'new', projectStatus: 'quote_only', serviceTitle: 'Test', description: 'Eine Anfrage mit genug Text darin.' },
        ...system,
      })
    ).id
    ids['customer-messages'] = (
      await payload.create({
        collection: 'customer-messages',
        data: { customer, status: 'sent', locale: 'de', subject: 'Test', body: 'Test' },
      })
    ).id
    ids['maintenance-enrollments'] = (
      await payload.create({
        collection: 'maintenance-enrollments',
        data: { customer, source: 'assigned', offerStatus: 'sent', title: 'Test', monthlyNet: 5000, vatRate: 19 },
        context: { maintenanceSystem: true },
      })
    ).id
    ids['product-subscriptions'] = (
      await payload.create({
        collection: 'product-subscriptions',
        data: { customer, title: 'Test', packageName: 'Test', monthlyNet: 1000, vatRate: 19 },
        ...system,
      })
    ).id
    ids['trial-codes'] = (
      await payload.create({
        collection: 'trial-codes',
        data: { code: `MT${randomBytes(4).toString('hex').toUpperCase()}`, months: 3, usage: 'single', active: false, startsAt: now, endsAt: now },
      })
    ).id
    ids['form-submissions'] = (
      await payload.create({
        collection: 'form-submissions',
        data: { name: 'Visitor', email: `matrix-visitor-${stamp}@example.test`, topic: 'other', message: 'A test message.', locale: 'de', status: 'new' },
      })
    ).id
    ids['enquiry-drafts'] = (
      await payload.create({
        collection: 'enquiry-drafts',
        data: { enquiryCollection: 'form-submissions', enquiryId: ids['form-submissions'], status: 'ready', requestId: randomUUID(), draft: 'x' },
      })
    ).id
    ids['discount-codes'] = (
      await payload.create({
        collection: 'discount-codes',
        data: { code: `MX${randomBytes(4).toString('hex').toUpperCase()}`, percent: 5, usage: 'unlimited', active: false, startsAt: now, endsAt: now },
      })
    ).id
    for (const label of ['customer A', 'customer B', 'unverified', 'suspended'] as const)
      tokens[label] = await signIn(accounts[label])
    tokens.admin = (await payload.login({ collection: 'users', data: { email: admin.email, password } })).token
    // Signed in first, then locked out: the open session must be worth nothing.
    await payload.update({ collection: 'customers', id: accounts.unverified.id, data: { _verified: false } })
    await payload.update({ collection: 'customers', id: accounts.suspended.id, data: { suspended: true } })
  })

  afterAll(async () => {
    vi.unstubAllEnvs()
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: { orderingEnabled: previous.orderingEnabled, vatRate: previous.vatRate },
    })
    const mine = { customer: { in: Object.values(accounts).map(({ id }) => id) } }
    for (const collection of ['customer-messages', 'maintenance-enrollments', 'product-subscriptions', 'invoices', 'bills', 'orders', 'quote-requests'] as CollectionSlug[])
      await payload.delete({ collection, where: mine, ...system })
    if (ids['discount-codes']) await payload.delete({ collection: 'discount-codes', id: ids['discount-codes'] })
    if (ids['trial-codes']) await payload.delete({ collection: 'trial-codes', id: ids['trial-codes'] })
    if (service) await payload.delete({ collection: 'services', id: service.id })
    for (const collection of ['form-submissions', 'customers', 'users'] as const)
      await payload.delete({ collection, where: { email: { like: `-${stamp}@example.test` } } })
    await rm(invoices, { recursive: true, force: true })
  })

  it('gives every person exactly what the rules say', async () => {
    const actual: [string, Record<Person, Result>][] = []
    for (const [name, , attempt] of operations) {
      const row = {} as Record<Person, Result>
      for (const person of people) row[person] = await attempt(person)
      actual.push([name, row])
    }
    expect(actual).toEqual(operations.map(([name, expected]) => [name, expected]))

    const cell = (expected: Result, got: Result) =>
      expected === got ? (got === 'yes' ? 'allowed' : '–') : `**${got}, expected ${expected}**`
    const table = [
      '# Permission matrix',
      '',
      'Written by `tests/int/permission-matrix.int.spec.ts`, which tries every operation as every',
      'person against customer B’s records. A dash means refused. Expected and actual results are the',
      'same in every cell; a difference fails the test. After a deliberate change of the rules run the',
      'test with `WRITE_PERMISSION_MATRIX=1`.',
      '',
      `| Operation | ${people.join(' | ')} |`,
      `| --- | ${people.map(() => '---').join(' | ')} |`,
      ...operations.map(
        ([name, expected], index) =>
          `| ${name} | ${people.map((person) => cell(expected[person], actual[index][1][person])).join(' | ')} |`,
      ),
      '',
    ].join('\n')
    const file = path.resolve('docs/permission-matrix.md')
    if (process.env.WRITE_PERMISSION_MATRIX === '1') await writeFile(file, table)
    expect(await readFile(file, 'utf8')).toBe(table)
  }, 60_000)
})
