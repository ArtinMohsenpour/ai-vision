import type { InvoiceData, InvoiceKind } from '@/lib/invoices/types'

/** A realistic invoice snapshot for template and storage tests. */
export function invoiceFixture(
  kind: InvoiceKind = 'invoice',
  locale: 'de' | 'en' = 'de',
  overrides: Partial<InvoiceData> = {},
): InvoiceData {
  const document = { net: 970000, vat: 0, gross: 970000 }
  const deposit = { net: 194000, vat: 0, gross: 194000 }
  return {
    version: 1,
    kind,
    number: kind === 'final' ? 'TEST-RE-2026-0002' : 'TEST-RE-2026-0001',
    testMode: true,
    locale,
    issuedAt: '2026-12-07T10:00:00.000Z',
    paidAt: '2026-12-07T09:58:00.000Z',
    paymentMethod: kind === 'final' ? 'bank_transfer' : 'stripe',
    seller: {
      legalName: 'Rheino – Inhaber Max Mustermann',
      street: 'Rheinuferstraße 12',
      postalCode: '50667',
      city: 'Köln',
      country: 'Deutschland',
      email: 'hallo@rheino.de',
      phone: '+49 221 123456',
      website: 'rheino.de',
      taxNumber: '214/5000/1234',
      vatId: null,
      bankName: 'Sparkasse KölnBonn',
      iban: 'DE02370501980001802057',
      bic: 'COLSDE33XXX',
      footerNote: 'Vielen Dank für Ihr Vertrauen.',
      smallBusiness: true,
    },
    buyer: {
      name: 'Erika Mustermann',
      company: 'Café am Dom GmbH',
      address: ['Domkloster 4', '50667 Köln'],
      vatId: null,
      customerNumber: 'K-0042',
    },
    reference: { type: 'order', number: 'R-2026-0042', title: 'Websites', date: '2026-12-04' },
    lines: [
      { title: 'Starter-Website', hours: null, rate: null, net: 20000 },
      { title: 'Individuelles Design', hours: null, rate: null, net: 90000 },
      { title: 'Inhalte selbst ändern (CMS)', hours: null, rate: null, net: 60000 },
      { title: 'Konzeption und Umsetzung', hours: 7.5, rate: 12000, net: 90000 },
      { title: 'Online bezahlen (Stripe)', hours: null, rate: null, net: 740000 },
    ],
    discount: { code: 'PREVIEW50', percent: 50, amount: 30000 },
    recurring: [
      { kind: 'answer', title: 'Hosting jährlich', amount: 15000, interval: 'year' },
      { kind: 'maintenance', plan: 'plus', amount: 20000, interval: 'month' },
    ],
    vatRate: 0,
    reverseCharge: false,
    document,
    depositPercent: 20,
    taxNote: 'smallBusiness',
    deductions:
      kind === 'final'
        ? [{ number: 'TEST-RE-2026-0001', issuedAt: '2026-12-04T10:00:00.000Z', amounts: deposit }]
        : [],
    due:
      kind === 'invoice'
        ? document
        : kind === 'deposit'
          ? deposit
          : { net: 776000, vat: 0, gross: 776000 },
    serviceDate:
      kind === 'final' ? { kind: 'invoiceDate' } : { kind: 'prepaid', until: '2026-12-21' },
    ...overrides,
  }
}
