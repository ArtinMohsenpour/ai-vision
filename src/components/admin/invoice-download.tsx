import type { UIFieldServerComponent } from 'payload'

/** Invoices: the stored PDF, exactly as issued. */
const InvoiceDownload: UIFieldServerComponent = ({ id }) => {
  if (!id) return null
  return (
    <div className="field-type">
      <a
        className="btn btn--style-primary btn--size-medium"
        href={`/api/invoice-pdf/${id}`}
        download
      >
        Download PDF
      </a>
    </div>
  )
}

export default InvoiceDownload
