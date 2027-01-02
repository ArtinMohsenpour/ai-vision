import type { CollectionSlug, Payload, Where } from 'payload'

/** Records that belong to a customer account through their `customer` field. */
const OWNED = [
  'orders',
  'bills',
  'invoices',
  'quote-requests',
  'customer-messages',
  'maintenance-enrollments',
  'product-subscriptions',
] as const satisfies CollectionSlug[]

/** Never part of an export: they protect the account and say nothing about the person. */
const SECRETS = new Set([
  'password',
  'hash',
  'salt',
  'sessions',
  'resetPasswordToken',
  'resetPasswordExpiration',
  '_verificationToken',
  'loginAttempts',
  'lockUntil',
])

const withoutSecrets = (doc: object) =>
  Object.fromEntries(Object.entries(doc).filter(([key]) => !SECRETS.has(key)))

const normalized = (email: string) => email.trim().toLowerCase()

async function every(payload: Payload, collection: CollectionSlug, where: Where) {
  const { docs } = await payload.find({
    collection,
    where,
    sort: 'id',
    depth: 0,
    pagination: false,
    overrideAccess: true,
    // The lists of related records are exported on their own.
    ...({ joins: false } as object),
  })
  return docs.map(withoutSecrets)
}

/**
 * Everything the website stores about one email address, for a request under Art. 15 or 20 GDPR:
 * the account, its records, contact enquiries sent with the address and entries of the security
 * log. Read docs/security.md first: the asking person must be the owner of the address, and the
 * notes in it are written by us.
 */
export async function exportCustomerData(payload: Payload, address: string) {
  const email = normalized(address)
  const accounts = await every(payload, 'customers', { email: { equals: email } })
  const id = (accounts[0] as { id?: number } | undefined)?.id
  const records: Record<string, object[]> = {}
  for (const collection of OWNED)
    records[collection] = id ? await every(payload, collection, { customer: { equals: id } }) : []
  return {
    email,
    exportedAt: new Date().toISOString(),
    account: accounts[0] ?? null,
    ...records,
    'form-submissions': await every(payload, 'form-submissions', { email: { equals: email } }),
    'security-events': id
      ? await every(payload, 'security-events', { account: { equals: `customer ${id}` } })
      : [],
  }
}

export type Erased = {
  enquiries: number
  account: 'none' | 'deleted' | 'kept'
  /** Why the account stays: the rule that stopped the deletion. */
  reason?: string
}

/**
 * Deletes what may be deleted for one email address (Art. 17 GDPR): contact enquiries with their AI
 * drafts, and the account with its messages, quote requests, drafts and login data. An account with
 * orders or sent bills stays, because those must be kept for 8 years; the Customers collection
 * decides that.
 */
export async function eraseCustomerData(payload: Payload, address: string): Promise<Erased> {
  const email = normalized(address)
  const { docs: enquiries, errors } = await payload.delete({
    collection: 'form-submissions',
    where: { email: { equals: email } },
    depth: 0,
    overrideAccess: true,
  })
  if (errors.length) throw new Error('Not every contact enquiry could be deleted.')
  const { docs } = await payload.find({
    collection: 'customers',
    where: { email: { equals: email } },
    limit: 1,
    depth: 0,
    joins: false,
    overrideAccess: true,
  })
  if (!docs[0]) return { enquiries: enquiries.length, account: 'none' }
  try {
    await payload.delete({ collection: 'customers', id: docs[0].id, overrideAccess: true })
  } catch (error) {
    if ((error as { status?: number }).status !== 400) throw error
    return { enquiries: enquiries.length, account: 'kept', reason: (error as Error).message }
  }
  // The log names the account by its number only; without the account it names nobody.
  return { enquiries: enquiries.length, account: 'deleted' }
}
