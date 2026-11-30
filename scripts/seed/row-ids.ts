type Row = Record<string, unknown>

// Localized arrays and blocks keep their own rows per language. Every other array is shared, so
// the English update must reuse the German row ids or Payload would replace the German rows.
const LOCALIZED_ARRAYS = new Set(['sections', 'keyPoints', 'baseIncludes', 'includes'])

/** Copy the row ids of the saved German document onto the English data. */
export function withRowIds(shared: unknown, translated: unknown): unknown {
  if (Array.isArray(translated) && Array.isArray(shared)) {
    return translated.map((row, index) => {
      const existing = shared[index] as Row | undefined
      return existing && row && typeof row === 'object'
        ? { ...(withRowIds(existing, row) as Row), id: existing.id }
        : row
    })
  }
  if (translated && typeof translated === 'object' && shared && typeof shared === 'object') {
    return Object.fromEntries(
      Object.entries(translated as Row).map(([key, value]) => [
        key,
        LOCALIZED_ARRAYS.has(key) ? value : withRowIds((shared as Row)[key], value),
      ]),
    )
  }
  return translated
}
