import type { Access, Where } from 'payload'

import { hasGrantedCustomerSession } from './customer-session'

/**
 * Read access for records that belong to one customer (field `customer`). The admin reads
 * everything; a verified, not suspended customer with a website session reads their own records
 * that also match `where` (for example only sent bills); everyone else reads nothing.
 */
export const ownCustomerRecords =
  (where?: Where): Access =>
  async ({ req }) => {
    const { user } = req
    if (user?.collection === 'users') return true
    if (user?.collection !== 'customers' || user._verified !== true || user.suspended) return false
    if (!(await hasGrantedCustomerSession(req))) return false
    return { and: [{ customer: { equals: user.id } }, ...(where ? [where] : [])] }
  }
