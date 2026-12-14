import type { UIFieldServerComponent } from 'payload'

import { invoiceStatus, invoiceStatusText, type InvoiceTarget } from '@/lib/invoices/issue'
import type { Bill, Order } from '@/payload-types'

/** Orders and bills: each payment with its invoice (and a download), or why it has none. */
const InvoiceStatus: UIFieldServerComponent = async ({ payload, collectionSlug, id }) => {
  if (!id || (collectionSlug !== 'orders' && collectionSlug !== 'bills')) return null
  const doc = await payload.findByID({
    collection: collectionSlug,
    id,
    depth: 0,
    overrideAccess: true,
    disableErrors: true,
  })
  if (!doc) return null
  const target = (
    collectionSlug === 'orders'
      ? { type: 'order', doc: doc as Order }
      : { type: 'bill', doc: doc as Bill }
  ) as InvoiceTarget
  const entries = await invoiceStatus(payload, target)
  if (!entries.length) return null
  return (
    <div className="field-type" data-invoice-status="">
      <span className="field-label">Invoices for these payments</span>
      <ul style={{ margin: 0, paddingLeft: '1rem' }}>
        {entries.map((entry) => (
          <li key={entry.key} style={{ marginBottom: '0.25rem' }}>
            {invoiceStatusText(entry)}
            {entry.invoice && (
              <>
                {' · '}
                <a href={`/api/invoice-pdf/${entry.invoice.id}`} download>
                  Download PDF
                </a>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

export default InvoiceStatus
