import type { JSONFieldServerComponent } from 'payload'

/**
 * Read-only JSON as plain text. Payload's own JSON field loads its editor from a public CDN, and no
 * foreign script may run in the admin (src/lib/security-headers.ts).
 */
const JsonView: JSONFieldServerComponent = ({ clientField, data, path }) => {
  const value: unknown = data?.[path]
  const label = typeof clientField.label === 'string' ? clientField.label : clientField.name
  const description = clientField.admin?.description
  if (value === undefined || value === null) return null
  return (
    <div className="field-type json-view">
      <details>
        <summary className="field-label">{label}</summary>
        <pre>{JSON.stringify(value, null, 2)}</pre>
      </details>
      {typeof description === 'string' && <p className="field-description">{description}</p>}
    </div>
  )
}

export default JsonView
