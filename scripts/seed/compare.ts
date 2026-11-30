/**
 * Content without generated IDs, empty fields and the defaults Payload inserts into unused items,
 * so a saved page can be compared with the starter content it was seeded from.
 */
export function contentValues(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(contentValues)
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, raw]) => {
      if (
        key === 'id' ||
        (key === 'headingPosition' && raw === 'above') ||
        (key === 'imageFit' && raw === 'natural') ||
        (key === 'offerLayout' && raw === 'extras') ||
        (key === 'stepsLayout' && raw === 'timeline')
      )
        return []
      const child = contentValues(raw)
      if (
        child == null ||
        child === '' ||
        child === false ||
        (typeof child === 'object' && Object.keys(child).length === 0)
      )
        return []
      return [[key, child]]
    }),
  )
}
