/**
 * The project description of a quote request. Shared by the server (which validates it) and the
 * quote form (which counts it), so both clean and count the text the same way: JavaScript
 * `.length` of the cleaned text.
 */
export const DESCRIPTION_MIN = 20
export const DESCRIPTION_MAX = 5000

/** A string with `\n` line breaks and no other control characters (tabs stay), trimmed. */
export function cleanDescription(value: unknown): string {
  if (typeof value !== 'string') return ''
  return (
    value
      .replace(/\r\n?/g, '\n')
      .replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/g, '')
      .trim()
  )
}
