/**
 * The project description typed into a quote form, kept in this browser only so a sign-in,
 * sign-up or email verification does not lose it. It can contain personal data, so it never goes
 * into the URL, and it expires after 7 days (and is removed once the request is sent).
 */
const PREFIX = 'rheino-quote:'
const MAX_AGE = 7 * 24 * 60 * 60 * 1000

type Saved = { v: 1; text: string; savedAt: number }

export function saveQuoteDraft(slug: string, text: string, now = Date.now()) {
  try {
    if (!text) {
      window.localStorage.removeItem(PREFIX + slug)
      return
    }
    const value: Saved = { v: 1, text, savedAt: now }
    window.localStorage.setItem(PREFIX + slug, JSON.stringify(value))
  } catch {
    // Private mode, blocked or full storage: the text still lives in the form.
  }
}

/** The saved text, or '' when there is none or it is older than 7 days. */
export function readQuoteDraft(slug: string, now = Date.now()): string {
  try {
    const raw = window.localStorage.getItem(PREFIX + slug)
    if (!raw) return ''
    const saved = JSON.parse(raw) as Partial<Saved> | null
    if (
      saved?.v !== 1 ||
      typeof saved.text !== 'string' ||
      typeof saved.savedAt !== 'number' ||
      now - saved.savedAt > MAX_AGE
    ) {
      window.localStorage.removeItem(PREFIX + slug)
      return ''
    }
    return saved.text
  } catch {
    return ''
  }
}

/** Removes the draft after the request was sent. */
export function clearQuoteDraft(slug: string) {
  try {
    window.localStorage.removeItem(PREFIX + slug)
  } catch {
    // Nothing to clear.
  }
}
