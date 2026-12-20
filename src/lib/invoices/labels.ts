import type { InvoiceData, InvoiceKind } from './types'

/** Wording and number formats on the invoice PDF, in the language of the payment. */
export function invoiceLabels(locale: 'de' | 'en') {
  const de = locale === 'de'
  const intl = de ? 'de-DE' : 'en-GB'
  const money = new Intl.NumberFormat(intl, {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  const hours = new Intl.NumberFormat(intl, { maximumFractionDigits: 2 })
  const date = new Intl.DateTimeFormat(intl, {
    timeZone: 'Europe/Berlin',
    day: '2-digit',
    month: de ? '2-digit' : 'short',
    year: 'numeric',
  })
  /** A Berlin calendar day ("YYYY-MM-DD") or an ISO timestamp. */
  const day = (value: string) =>
    date.format(new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00Z` : value))
  const euros = (cents: number) => money.format(cents / 100)

  const titles: Record<InvoiceKind, string> = de
    ? { invoice: 'Rechnung', deposit: 'Anzahlungsrechnung', final: 'Schlussrechnung' }
    : { invoice: 'Invoice', deposit: 'Advance invoice', final: 'Final invoice' }

  return {
    euros,
    day,
    negative: (cents: number) => `−${euros(cents)}`,
    title: (kind: InvoiceKind) => titles[kind],
    quantity: (h: number, rate: number) =>
      de ? `${hours.format(h)} Std. × ${euros(rate)}` : `${hours.format(h)} h × ${euros(rate)}`,
    sender: de ? 'Absender' : 'From',
    number: de ? 'Rechnungsnummer' : 'Invoice number',
    issued: de ? 'Rechnungsdatum' : 'Invoice date',
    customerNumber: de ? 'Kundennummer' : 'Customer number',
    reference: (type: 'order' | 'bill') =>
      type === 'order'
        ? de
          ? 'Bestellung'
          : 'Order'
        : de
          ? 'Zahlungsanforderung'
          : 'Payment request',
    vatId: de ? 'USt-IdNr.' : 'VAT ID',
    taxNumber: de ? 'Steuernummer' : 'Tax number',
    service: de ? 'Leistung' : 'Service',
    serviceDate: (value: InvoiceData['serviceDate']) => {
      if (value.kind === 'period')
        return value.from === value.until
          ? day(value.from)
          : `${day(value.from)} – ${day(value.until)}`
      if (value.kind === 'prepaid')
        return de
          ? `Vorauszahlung; Leistung voraussichtlich bis ${day(value.until)}`
          : `Paid in advance; service expected by ${day(value.until)}`
      return de ? 'entspricht dem Rechnungsdatum' : 'same as the invoice date'
    },
    intro: (data: InvoiceData) => {
      const ref = `${data.reference.number}${data.reference.title ? ` (${data.reference.title})` : ''}`
      if (data.kind === 'deposit')
        return de
          ? `für Ihren Auftrag ${ref} berechnen wir Ihnen ${data.depositPercent ? `die vereinbarte Anzahlung von ${data.depositPercent} %` : 'die folgende Teilzahlung'}.`
          : `for your order ${ref} we invoice ${data.depositPercent ? `the agreed advance payment of ${data.depositPercent}%` : 'the following partial payment'}.`
      if (data.kind === 'final')
        return de
          ? `für Ihren Auftrag ${ref} stellen wir Ihnen die Schlussrechnung. Bereits berechnete Anzahlungen sind abgezogen.`
          : `this is the final invoice for your order ${ref}. Advance invoices already issued are deducted.`
      return de
        ? `vielen Dank für Ihren Auftrag ${ref}. Wir berechnen Ihnen folgende Leistungen.`
        : `thank you for your order ${ref}. We invoice the following services.`
    },
    greeting: (name: string) => (de ? `Guten Tag ${name},` : `Dear ${name},`),
    position: de ? 'Pos.' : 'No.',
    description: de ? 'Beschreibung' : 'Description',
    quantityHeader: de ? 'Menge' : 'Quantity',
    amount: de ? 'Betrag' : 'Amount',
    discount: (code: string, percent: number) =>
      de ? `Rabatt ${code} (−${percent} %)` : `Discount ${code} (−${percent}%)`,
    subtotal: de ? 'Zwischensumme' : 'Subtotal',
    net: de ? 'Nettobetrag' : 'Net amount',
    vat: (rate: number) => (de ? `Umsatzsteuer ${rate} %` : `VAT ${rate}%`),
    total: de ? 'Gesamtbetrag' : 'Total',
    orderTotal: de ? 'Auftragssumme' : 'Order total',
    thisInvoice: (kind: InvoiceKind, percent: number | null) =>
      kind === 'deposit'
        ? de
          ? `Anzahlung${percent ? ` ${percent} %` : ''}`
          : `Advance payment${percent ? ` ${percent}%` : ''}`
        : de
          ? 'Restbetrag'
          : 'Remaining amount',
    deduction: (number: string, issued: string) =>
      de
        ? `abzgl. Anzahlungsrechnung ${number} vom ${issued}`
        : `less advance invoice ${number} of ${issued}`,
    netAmount: de ? 'netto' : 'net',
    vatAmount: de ? 'USt.' : 'VAT',
    due: de ? 'Rechnungsbetrag' : 'Amount of this invoice',
    paid: (date: string, method: InvoiceData['paymentMethod']) => {
      const how =
        method === 'stripe'
          ? de
            ? 'per Karte/Stripe'
            : 'by card/Stripe'
          : method === 'bank_transfer'
            ? de
              ? 'per Überweisung'
              : 'by bank transfer'
            : ''
      return de ? `Bezahlt am ${date} ${how}`.trim() : `Paid on ${date} ${how}`.trim()
    },
    nothingDue: de ? 'Es ist kein Betrag mehr offen.' : 'Nothing is left to pay.',
    taxNote: (note: InvoiceData['taxNote'], buyerVatId: string | null) =>
      note === 'smallBusiness'
        ? de
          ? 'Gemäß §\u00a019\u00a0UStG wird keine Umsatzsteuer berechnet.'
          : 'No VAT is charged under the small-business rule (§\u00a019\u00a0UStG).'
        : note === 'reverseCharge'
          ? de
            ? `Steuerschuldnerschaft des Leistungsempfängers${buyerVatId ? ` (USt-IdNr. ${buyerVatId})` : ''}.`
            : `Reverse charge: the recipient is liable for VAT${buyerVatId ? ` (VAT ID ${buyerVatId})` : ''}.`
          : null,
    recurringTitle: de ? 'Nach dem Start, separat berechnet' : 'After launch, billed separately',
    recurring: (item: InvoiceData['recurring'][number]) =>
      item.kind === 'maintenance'
        ? item.plan === 'plus'
          ? de
            ? 'Wartung Plus'
            : 'Maintenance Plus'
          : de
            ? 'Wartung'
            : 'Maintenance'
        : item.title,
    per: (interval: 'month' | 'year') =>
      interval === 'year' ? (de ? '/ Jahr' : '/ year') : de ? '/ Monat' : '/ month',
    contact: de ? 'Kontakt' : 'Contact',
    bank: de ? 'Bankverbindung' : 'Bank details',
    page: (n: number, total: number) => (de ? `Seite ${n} von ${total}` : `Page ${n} of ${total}`),
    test: de ? 'TEST – keine gültige Rechnung' : 'TEST – not a valid invoice',
  }
}

export type InvoiceLabels = ReturnType<typeof invoiceLabels>
