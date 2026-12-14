import type { Payload } from 'payload'

import type { Customer, Invoice } from '@/payload-types'

/**
 * The invoice the viewer may download, or null: the admin may download any invoice, a customer
 * only their own (read with their access rules), everybody else none. A foreign invoice and a
 * missing one look the same.
 */
export async function findDownloadableInvoice(
  payload: Payload,
  id: number,
  viewer: { customer: Customer | null; admin: boolean },
): Promise<Invoice | null> {
  if (!Number.isSafeInteger(id) || id < 1) return null
  if (viewer.admin)
    return (await payload.findByID({
      collection: 'invoices',
      id,
      depth: 0,
      overrideAccess: true,
      disableErrors: true,
    })) as Invoice | null
  if (!viewer.customer) return null
  return payload
    .findByID({
      collection: 'invoices',
      id,
      depth: 0,
      user: { ...viewer.customer, collection: 'customers' },
      overrideAccess: false,
    })
    .catch(() => null)
}
