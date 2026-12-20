import { createHash, randomUUID } from 'node:crypto'
import { link, mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'

import type { Payload } from 'payload'

import { berlinDay } from '@/lib/shop/discount'
import type { Invoice } from '@/payload-types'
import { renderInvoicePdf } from './pdf/render'
import type { InvoiceData } from './types'

/*
 * Issued invoice PDFs live in a private folder (never in `media`): `INVOICE_DIR`, by default
 * `./private/invoices`. Each file is written once, its SHA-256 is stored on the invoice, and a
 * download checks it. Back the folder up together with the database.
 */

/** The file is missing or no longer matches its checksum. */
export class InvoiceFileError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InvoiceFileError'
  }
}

export function invoiceDir(): string {
  return path.resolve(process.env.INVOICE_DIR || path.join(process.cwd(), 'private/invoices'))
}

const sha256 = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex')

/**
 * `<year>/<number>-<hash of the payment>.pdf`. The payment part keeps a file of another invoice
 * that once had the same number (after a database restore or reset) from ever being adopted.
 */
export function invoiceFileName(invoice: Pick<Invoice, 'issuedAt' | 'number' | 'paymentKey'>) {
  const year = berlinDay(invoice.issuedAt).slice(0, 4)
  return `${year}/${invoice.number}-${sha256(invoice.paymentKey).slice(0, 10)}.pdf`
}

/** `<year>/<number>.pdf` inside the invoice folder; refuses anything that would leave it. */
function filePath(fileName: string) {
  const root = invoiceDir()
  const full = path.resolve(root, fileName)
  if (!full.startsWith(`${root}${path.sep}`))
    throw new InvoiceFileError(`Bad invoice path ${fileName}`)
  return full
}

/** Writes the file only if it does not exist yet (atomically); returns the bytes on disk. */
async function writeOnce(full: string, bytes: () => Promise<Buffer>): Promise<Buffer> {
  await mkdir(path.dirname(full), { recursive: true })
  const existing = await readFile(full).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return null
    throw error
  })
  if (existing) return existing
  const content = await bytes()
  const temporary = `${full}.${randomUUID()}.tmp`
  await writeFile(temporary, content, { flag: 'wx' })
  try {
    await link(temporary, full)
    return content
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
    return readFile(full)
  } finally {
    await unlink(temporary).catch(() => {})
  }
}

/**
 * Makes sure the invoice's PDF exists: draws it from the stored snapshot and records its file
 * name and checksum, once. A file already on disk is kept, never rewritten. Null when the invoice
 * does not exist (for example its transaction has not committed yet).
 */
export async function ensureInvoicePdf(payload: Payload, id: number): Promise<Invoice | null> {
  const read = () =>
    payload.findByID({
      collection: 'invoices',
      id,
      depth: 0,
      overrideAccess: true,
      disableErrors: true,
    }) as Promise<Invoice | null>
  const invoice = await read()
  if (!invoice || invoice.pdf?.sha256) return invoice
  const fileName = invoiceFileName(invoice)
  const bytes = await writeOnce(filePath(fileName), () =>
    renderInvoicePdf(invoice.data as InvoiceData),
  )
  try {
    return await payload.update({
      collection: 'invoices',
      id,
      data: {
        pdf: {
          fileName,
          sha256: sha256(bytes),
          size: bytes.length,
          renderedAt: new Date().toISOString(),
        },
      },
      depth: 0,
      overrideAccess: true,
      context: { shopSystem: true },
    })
  } catch (error) {
    // Another request recorded it first.
    const current = await read()
    if (current?.pdf?.sha256) return current
    throw error
  }
}

/** The stored PDF, checked against its checksum. */
export async function readInvoicePdf(invoice: Invoice): Promise<Buffer> {
  const { fileName, sha256: expected } = invoice.pdf ?? {}
  if (!fileName || !expected) throw new InvoiceFileError(`Invoice ${invoice.number} has no PDF yet`)
  const bytes = await readFile(filePath(fileName)).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT')
      throw new InvoiceFileError(`The PDF of ${invoice.number} is missing`)
    throw error
  })
  if (sha256(bytes) !== expected)
    throw new InvoiceFileError(`The PDF of ${invoice.number} does not match its checksum`)
  return bytes
}
