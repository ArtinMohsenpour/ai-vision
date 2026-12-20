/** Limits shared by the collection, the email and the portal. */
export const MESSAGE_LIMITS = { subject: 120, body: 5000, linkLabel: 60, linkUrl: 500 } as const

/** Paragraphs of a plain-text message: blank lines separate them, single line breaks stay. */
export function messageParagraphs(body: string | null | undefined): string[] {
  return (body ?? '')
    .replace(/\r\n?/g, '\n')
    .split(/\n[ \t]*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
}

/**
 * A link the customer may open from a message: https anywhere, plain http only for a local
 * development host. Returns the normalized URL or null.
 */
export function safeMessageLink(value: string | null | undefined): string | null {
  const raw = value?.trim()
  if (!raw) return null
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (url.username || url.password) return null
  if (url.protocol === 'https:') return url.href
  const local =
    /^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname) || url.hostname.endsWith('.localhost')
  return url.protocol === 'http:' && local ? url.href : null
}
