// @vitest-environment node
import { createHash, randomUUID } from 'node:crypto'
import { mkdtemp, readFile, rm, stat, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { deductionRows } from '@/lib/invoices/pdf/invoice-document'
import { invoiceLabels } from '@/lib/invoices/labels'
import { renderInvoicePdf } from '@/lib/invoices/pdf/render'
import { findDownloadableInvoice } from '@/lib/invoices/download'
import {
  ensureInvoicePdf,
  InvoiceFileError,
  invoiceFileName,
  readInvoicePdf,
} from '@/lib/invoices/storage'
import config from '@/payload.config'
import type { Customer, Invoice, Order } from '@/payload-types'
import { invoiceFixture } from './invoice-fixture'

let payload: Payload
let dir: string
let customer: Customer
let order: Order
const stamp = randomUUID().slice(0, 8)
const system = { overrideAccess: true, context: { shopSystem: true } } as const
let made = 0

/** An issued invoice record without a stored PDF. */
async function issued(): Promise<Invoice> {
  made += 1
  const number = `TEST-PDF${stamp.toUpperCase()}-2026-${String(made).padStart(4, '0')}`
  return payload.create({
    collection: 'invoices',
    data: {
      number,
      kind: 'invoice',
      testMode: true,
      customer: customer.id,
      order: order.id,
      paymentKey: `test:pdf:${stamp}:${made}`,
      issuedAt: '2026-12-07T10:00:00.000Z',
      paidAt: '2026-12-07T09:58:00.000Z',
      paymentMethod: 'stripe',
      locale: 'de',
      data: invoiceFixture('invoice', 'de', { number }),
      amount: 970000,
    },
    ...system,
  })
}

const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex')

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'rheino-invoices-'))
  process.env.INVOICE_DIR = dir
  payload = await getPayload({ config: await config })
  customer = await payload.create({
    collection: 'customers',
    data: {
      email: `invoice-pdf-${stamp}@example.test`,
      password: `Invoice pdf password ${stamp}!`,
      firstName: 'Test',
      lastName: 'Customer',
      businessConfirmedAt: new Date().toISOString(),
      _verified: true,
    },
  })
  order = await payload.create({
    collection: 'orders',
    data: {
      customer: customer.id,
      locale: 'de',
      status: 'awaiting_payment',
      snapshot: { total: 970000 },
    },
    ...system,
  })
})

afterAll(async () => {
  await payload.delete({ collection: 'orders', id: order.id })
  await payload.delete({ collection: 'customers', id: customer.id })
  delete process.env.INVOICE_DIR
  await rm(dir, { recursive: true, force: true })
})

describe('invoice PDF', () => {
  it('renders a PDF for every kind and language', async () => {
    for (const kind of ['invoice', 'deposit', 'final'] as const)
      for (const locale of ['de', 'en'] as const) {
        const pdf = await renderInvoicePdf(invoiceFixture(kind, locale))
        expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-')
        expect(pdf.length).toBeGreaterThan(5000)
      }
  }, 30_000)

  it('renders reverse charge and 19 % VAT invoices', async () => {
    const vat = await renderInvoicePdf(
      invoiceFixture('invoice', 'de', {
        vatRate: 19,
        taxNote: null,
        document: { net: 100000, vat: 19000, gross: 119000 },
        due: { net: 100000, vat: 19000, gross: 119000 },
        seller: { ...invoiceFixture().seller, smallBusiness: false, vatId: 'DE123456789' },
      }),
    )
    expect(vat.subarray(0, 5).toString('latin1')).toBe('%PDF-')
    const reverse = await renderInvoicePdf(
      invoiceFixture('invoice', 'en', {
        reverseCharge: true,
        taxNote: 'reverseCharge',
        buyer: {
          ...invoiceFixture().buyer,
          vatId: 'ATU12345678',
          address: ['Ring 1', '1010 Wien', 'Österreich'],
        },
      }),
    )
    expect(reverse.subarray(0, 5).toString('latin1')).toBe('%PDF-')
  }, 30_000)
})

describe('invoice storage', () => {
  it('stores the PDF once with its checksum', async () => {
    const invoice = await issued()
    const stored = await ensureInvoicePdf(payload, invoice.id)
    const fileName = invoiceFileName(invoice)
    expect(fileName).toMatch(new RegExp(`^2026/${invoice.number}-[0-9a-f]{10}\\.pdf$`))
    const file = path.join(dir, fileName)
    const bytes = await readFile(file)
    expect(stored?.pdf).toMatchObject({
      fileName,
      sha256: sha256(bytes),
      size: bytes.length,
    })
    expect((await readInvoicePdf(stored!)).equals(bytes)).toBe(true)
  })

  it('re-renders a missing file once', async () => {
    const invoice = await issued()
    expect(invoice.pdf?.sha256).toBeFalsy()
    const stored = await ensureInvoicePdf(payload, invoice.id)
    expect(await readInvoicePdf(stored!)).toBeInstanceOf(Buffer)
    // Once recorded, a lost file is an error, not a silent new document.
    await unlink(path.join(dir, stored!.pdf!.fileName!))
    await expect(readInvoicePdf(stored!)).rejects.toBeInstanceOf(InvoiceFileError)
  })

  it('refuses a changed file', async () => {
    const stored = await ensureInvoicePdf(payload, (await issued()).id)
    const file = path.join(dir, stored!.pdf!.fileName!)
    const bytes = await readFile(file)
    bytes[bytes.length - 20] ^= 0xff
    await writeFile(file, bytes)
    await expect(readInvoicePdf(stored!)).rejects.toBeInstanceOf(InvoiceFileError)
  })

  it('never overwrites an existing file', async () => {
    const invoice = await issued()
    const first = await ensureInvoicePdf(payload, invoice.id)
    const file = path.join(dir, first!.pdf!.fileName!)
    const before = await stat(file)
    const again = await ensureInvoicePdf(payload, invoice.id)
    expect((await stat(file)).mtimeMs).toBe(before.mtimeMs)
    expect(again?.pdf?.sha256).toBe(first?.pdf?.sha256)
  })

  it('keeps a file written before the record was updated', async () => {
    const invoice = await issued()
    const file = path.join(dir, invoiceFileName(invoice))
    const bytes = await renderInvoicePdf(invoice.data as never)
    await writeFile(file, bytes)
    const stored = await ensureInvoicePdf(payload, invoice.id)
    expect(stored?.pdf?.sha256).toBe(sha256(bytes))
  })

  it('never adopts a file left by another invoice with the same number', async () => {
    const first = await ensureInvoicePdf(payload, (await issued()).id)
    const firstFile = path.join(dir, first!.pdf!.fileName!)
    const firstBytes = await readFile(firstFile)
    // A database restore or reset gives the number again, to a different payment.
    await payload.delete({ collection: 'invoices', id: first!.id, overrideAccess: true })
    const second = await payload.create({
      collection: 'invoices',
      data: {
        ...first!,
        id: undefined,
        pdf: undefined,
        paymentKey: `${first!.paymentKey}:other`,
      } as never,
      ...system,
    })
    const stored = await ensureInvoicePdf(payload, second.id)
    expect(stored!.pdf!.fileName).not.toBe(first!.pdf!.fileName)
    expect((await readFile(firstFile)).equals(firstBytes)).toBe(true)
  })

  it('returns null for an invoice that does not exist (yet)', async () => {
    expect(await ensureInvoicePdf(payload, 999_999_999)).toBeNull()
  })
})

describe('invoice downloads', () => {
  let other: Customer

  beforeAll(async () => {
    other = await payload.create({
      collection: 'customers',
      data: {
        email: `invoice-pdf-other-${stamp}@example.test`,
        password: `Invoice pdf password ${stamp}!`,
        firstName: 'Other',
        lastName: 'Customer',
        businessConfirmedAt: new Date().toISOString(),
        _verified: true,
      },
    })
  })

  afterAll(async () => {
    await payload.delete({ collection: 'customers', id: other.id })
  })

  it('lets the customer download their invoice', async () => {
    const invoice = await issued()
    const found = await findDownloadableInvoice(payload, invoice.id, { customer, admin: false })
    expect(found?.id).toBe(invoice.id)
  })

  it("refuses another customer's invoice", async () => {
    const invoice = await issued()
    expect(
      await findDownloadableInvoice(payload, invoice.id, { customer: other, admin: false }),
    ).toBeNull()
  })

  it('refuses visitors', async () => {
    const invoice = await issued()
    expect(
      await findDownloadableInvoice(payload, invoice.id, { customer: null, admin: false }),
    ).toBeNull()
  })

  it('lets the admin download any invoice', async () => {
    const invoice = await issued()
    const found = await findDownloadableInvoice(payload, invoice.id, {
      customer: null,
      admin: true,
    })
    expect(found?.id).toBe(invoice.id)
    expect(
      await findDownloadableInvoice(payload, 999_999_999, { customer: null, admin: true }),
    ).toBeNull()
  })
})

describe('final invoice deductions', () => {
  it('deduct net and VAT of each advance invoice when VAT is charged', () => {
    const t = invoiceLabels('de')
    const final = invoiceFixture('final', 'de', {
      vatRate: 19,
      taxNote: null,
      deductions: [
        {
          number: 'RE-2026-0001',
          issuedAt: '2026-12-04T10:00:00.000Z',
          amounts: { net: 291000, vat: 55290, gross: 346290 },
        },
      ],
    })
    const [row] = deductionRows(final, t)
    expect(row.value).toBe(t.negative(346290))
    expect(row.detail).toBe('netto 2.910,00\u00a0€ · USt. 19 % 552,90\u00a0€')
    expect(deductionRows({ ...final, vatRate: 0 }, t)[0].detail).toBeNull()
  })
})
