import { headers } from 'next/headers'
import { getPayload } from 'payload'

import { takeRateLimit } from '@/lib/customer-auth/rate-limit'
import { getCustomerSession } from '@/lib/customer-auth/session'
import { findDownloadableInvoice } from '@/lib/invoices/download'
import { ensureInvoicePdf, InvoiceFileError, readInvoicePdf } from '@/lib/invoices/storage'
import { noteSecurityEvent } from '@/lib/security-log'
import config from '@/payload.config'

export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'private, no-store' }
const notFound = () => new Response('Not found', { status: 404, headers: noStore })

/**
 * Downloads an invoice PDF: for the owning customer (website session) or the admin (Payload
 * session). Everyone else gets 404, the same as for a missing invoice.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^\d{1,10}$/.test(id)) return notFound()
  const session = await getCustomerSession()
  const payload = session?.payload ?? (await getPayload({ config }))
  const requestHeaders = await headers()
  const { user } = await payload.auth({ headers: requestHeaders })
  const invoice = await findDownloadableInvoice(payload, Number(id), {
    customer: session?.user ?? null,
    admin: user?.collection === 'users',
  })
  if (!invoice) return notFound()
  const account =
    user?.collection === 'users' ? `admin ${user.id}` : `customer ${session!.user.id}`
  if (!(await takeRateLimit(payload, `invoice-pdf:${account}`, 60, 3600))) {
    await noteSecurityEvent(payload, 'many-downloads', { account, headers: requestHeaders })
    return new Response('Too many downloads. Please try again later.', {
      status: 429,
      headers: noStore,
    })
  }
  try {
    const stored = invoice.pdf?.sha256 ? invoice : await ensureInvoicePdf(payload, invoice.id)
    if (!stored) return notFound()
    const bytes = await readInvoicePdf(stored)
    await noteSecurityEvent(payload, 'invoice-downloaded', {
      account,
      detail: stored.number,
      headers: requestHeaders,
    })
    return new Response(new Uint8Array(bytes), {
      headers: {
        ...noStore,
        'Content-Type': 'application/pdf',
        'Content-Length': String(bytes.length),
        'Content-Disposition': `attachment; filename="${stored.number}.pdf"`,
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    if (!(error instanceof InvoiceFileError)) throw error
    // Never draw a different document silently: the owner restores the file from the backup.
    payload.logger.error({ err: error, invoice: invoice.id }, 'Invoice PDF is missing or changed')
    return new Response('The invoice file is unavailable. Please contact us.', {
      status: 500,
      headers: noStore,
    })
  }
}
