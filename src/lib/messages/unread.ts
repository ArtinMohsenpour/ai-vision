import type { Payload } from 'payload'

import type { Customer } from '@/payload-types'

/** The customer's sent messages they have not opened yet, read with their own access. */
export async function unreadMessageCount(payload: Payload, user: Customer) {
  const { totalDocs } = await payload.count({
    collection: 'customer-messages',
    where: { readAt: { exists: false } },
    user: { ...user, collection: 'customers' },
    overrideAccess: false,
  })
  return totalDocs
}
