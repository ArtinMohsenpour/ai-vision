// @vitest-environment node
import { sql } from '@payloadcms/db-postgres'
import { randomUUID } from 'node:crypto'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { authTransaction } from '@/lib/customer-auth/transaction'
import {
  formatInvoiceNumber,
  invoiceRange,
  isFirstRealRange,
  nextInvoiceNumber,
} from '@/lib/invoices/number'
import { readSeller } from '@/lib/invoices/seller'
import config from '@/payload.config'
import type { ShopSetting } from '@/payload-types'

let payload: Payload
let previousSettings: ShopSetting
const stamp = randomUUID().slice(0, 6).toUpperCase()
const range = (name: string) => `TEST-T${stamp}${name}-2026`

class Rollback extends Error {}

describe('invoice numbers', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    previousSettings = await payload.findGlobal({ slug: 'shop-settings' })
  })

  afterAll(async () => {
    await payload.db.drizzle.execute(
      sql`DELETE FROM invoice_counters WHERE range LIKE ${`TEST-T${stamp}%`}`,
    )
    // As the system: only it may reset "Invoicing started".
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: { invoice: previousSettings.invoice ?? {} },
      context: { shopSystem: true },
    })
  })

  it('formats numbers and ranges', () => {
    expect(formatInvoiceNumber('RE-2026', 1)).toBe('RE-2026-0001')
    expect(formatInvoiceNumber('RE-2026', 12345)).toBe('RE-2026-12345')
    expect(invoiceRange('RE', 2026, false)).toBe('RE-2026')
    expect(invoiceRange('RE', 2026, true)).toBe('TEST-RE-2026')
  })

  it('numbers a range from its start and counts up', async () => {
    const taken = await authTransaction(payload, async (req) => [
      await nextInvoiceNumber(req, range('A'), 41),
      await nextInvoiceNumber(req, range('A'), 41),
    ])
    expect(taken).toEqual([41, 42])
  })

  it('gives no number to a rolled-back transaction', async () => {
    const first = await authTransaction(payload, (req) => nextInvoiceNumber(req, range('B'), 1))
    let lost = 0
    await authTransaction(payload, async (req) => {
      lost = await nextInvoiceNumber(req, range('B'), 1)
      throw new Rollback()
    }).catch((error: unknown) => {
      if (!(error instanceof Rollback)) throw error
    })
    const next = await authTransaction(payload, (req) => nextInvoiceNumber(req, range('B'), 1))
    expect(lost).toBe(first + 1)
    expect(next).toBe(first + 1)
  })

  it('gives concurrent transactions consecutive numbers', async () => {
    const taken = await Promise.all([
      authTransaction(payload, (req) => nextInvoiceNumber(req, range('C'), 1)),
      authTransaction(payload, (req) => nextInvoiceNumber(req, range('C'), 1)),
    ])
    expect(taken.sort()).toEqual([1, 2])
  })

  it('starts only the first real range at the chosen number', async () => {
    // Inside a transaction that is rolled back, so the real counters are never touched.
    await authTransaction(payload, async (req, db) => {
      await db.execute(sql`DELETE FROM invoice_counters WHERE range NOT LIKE 'TEST-%'`)
      expect(await isFirstRealRange(req)).toBe(true)
      await nextInvoiceNumber(req, range('D'), 1)
      expect(await isFirstRealRange(req)).toBe(true)
      await nextInvoiceNumber(req, `T${stamp}-2026`, 500)
      expect(await isFirstRealRange(req)).toBe(false)
      throw new Rollback()
    }).catch((error: unknown) => {
      if (!(error instanceof Rollback)) throw error
    })
  })

  it('reports missing seller details', async () => {
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: {
        invoice: {
          legalName: 'Rheino',
          street: 'Rheinufer 1',
          postalCode: '50667',
          city: 'Köln',
          country: 'Deutschland',
          email: 'hallo@rheino.example',
          taxNumber: '214/5000/1234',
          iban: null,
        },
      },
    })
    expect(await readSeller(payload)).toEqual({ missing: ['iban'] })
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: { invoice: { iban: 'DE02120300000000202051', taxNumber: null, vatId: null } },
    })
    expect(await readSeller(payload)).toEqual({ missing: ['taxNumber'] })
    await payload.updateGlobal({
      slug: 'shop-settings',
      data: { invoice: { taxNumber: '214/5000/1234', numberPrefix: 'RE', firstNumber: 7 } },
    })
    const ready = await readSeller(payload)
    expect(ready).toMatchObject({
      prefix: 'RE',
      firstNumber: 7,
      seller: { legalName: 'Rheino', iban: 'DE02120300000000202051', smallBusiness: true },
    })
  })
})
