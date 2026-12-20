import path from 'node:path'

import { Font, renderToBuffer } from '@react-pdf/renderer'

import type { InvoiceData } from '../types'
import { InvoiceDocument } from './invoice-document'

/** Inter (SIL Open Font License, see fonts/OFL.txt), embedded in every invoice. */
const fonts = path.join(process.cwd(), 'src/lib/invoices/pdf/fonts')
let registered = false

function registerFonts() {
  if (registered) return
  Font.register({
    family: 'Inter',
    fonts: [
      { src: path.join(fonts, 'inter-latin-400-normal.woff'), fontWeight: 400 },
      { src: path.join(fonts, 'inter-latin-600-normal.woff'), fontWeight: 600 },
    ],
  })
  // Never hyphenate names, numbers or IBANs.
  Font.registerHyphenationCallback((word) => [word])
  registered = true
}

/** Draws the invoice PDF from its stored snapshot. */
export async function renderInvoicePdf(data: InvoiceData): Promise<Buffer> {
  registerFonts()
  return renderToBuffer(<InvoiceDocument data={data} />)
}
