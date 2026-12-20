export const E_INVOICE_SLUG = 'e-rechnung-ki'

export const eInvoiceHighlights = [
  ['read', 'XRechnung und ZUGFeRD lesen', 'Read XRechnung and ZUGFeRD'],
  ['validate', 'E-Rechnungen technisch prüfen', 'Validate e-invoices'],
  ['extract', 'Daten aus PDFs und Scans mit KI', 'Extract data from PDFs and scans'],
  ['generate', 'XML und ZUGFeRD-PDF erstellen', 'Create XML and ZUGFeRD PDFs'],
  ['approve', 'Im Team prüfen und freigeben', 'Review and approve as a team'],
  ['integrate', 'Website-Integration oder eigene App', 'Website integration or standalone app'],
].map(([name, de, en]) => ({
  slug: E_INVOICE_SLUG,
  filename: `rheino-highlight-e-invoice-${name}.webp`,
  de,
  en,
}))
