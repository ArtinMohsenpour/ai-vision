/**
 * Customers reach the studio in writing or in an arranged video call, not by phone. Whole stored
 * texts, so a text the owner has edited no longer matches and stays.
 */
export const messageContactTexts = new Map<string, string>([
  [
    'Unkompliziert: per Video, am Telefon, über WhatsApp oder – in der Region Köln – persönlich. Wir klären Ihr Ziel, Ihren Alltag und Ihr Budget und sagen Ihnen ',
    'Unkompliziert: Sie schreiben uns per WhatsApp oder E-Mail. Wenn Sie möchten, vereinbaren wir ein Videogespräch oder – in der Region Köln – ein persönliches Treffen. Wir klären Ihr Ziel, Ihren Alltag und Ihr Budget und sagen Ihnen ',
  ],
  [
    'Straightforward: by video, phone, WhatsApp or – in the Cologne area – in person. We talk about your goal, your day-to-day work and your budget, and tell you ',
    'Straightforward: you write to us on WhatsApp or by email. If you like, we arrange a video call or – in the Cologne area – meet in person. We talk about your goal, your day-to-day work and your budget, and tell you ',
  ],
  [
    'Sie erzählen uns, was Sie vorhaben – über unsere Kontaktseite, per Video, Telefon, WhatsApp oder in der Region Köln persönlich. Passt ein Paket, können Sie diesen Schritt überspringen.',
    'Sie erzählen uns, was Sie vorhaben – über unsere Kontaktseite, per WhatsApp, im Videogespräch oder in der Region Köln persönlich. Passt ein Paket, können Sie diesen Schritt überspringen.',
  ],
  [
    'Tell us what you have in mind – via our contact page, by video, phone, WhatsApp or in person around Cologne. If a package fits, you can skip this step.',
    'Tell us what you have in mind – via our contact page, on WhatsApp, in a video call or in person around Cologne. If a package fits, you can skip this step.',
  ],
  ['Ja – per Video, Telefon oder vor Ort', 'Ja – per Video oder vor Ort'],
  ['Yes – by video, phone or in person', 'Yes – by video or in person'],
])

/** The same value with the current wording, or the value itself when nothing in it matches. */
export function toMessageContact<T>(value: T): T {
  if (typeof value === 'string') return (messageContactTexts.get(value) ?? value) as T
  if (!value || typeof value !== 'object') return value
  if (Array.isArray(value)) {
    const next = value.map(toMessageContact)
    return (next.some((item, index) => item !== value[index]) ? next : value) as T
  }
  const entries = Object.entries(value).map(([key, item]) => [key, toMessageContact(item)] as const)
  return entries.some(([key, item]) => item !== (value as Record<string, unknown>)[key])
    ? (Object.fromEntries(entries) as T)
    : value
}
