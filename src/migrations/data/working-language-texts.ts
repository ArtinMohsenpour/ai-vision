/**
 * What the website says about the languages the studio works in: live in English, in writing also
 * in German. Whole stored texts, so a text the owner has edited no longer matches and stays.
 */
export const workingLanguageTexts = new Map<string, string>([
  ['Kann ich mit Ihnen auch auf Englisch arbeiten?', 'In welcher Sprache arbeiten wir zusammen?'],
  ['Can we work together in English?', 'Which language do we work in?'],
  [
    'Sie sprechen mit dem Team, das baut – auf **Deutsch oder Englisch**, in Köln auch persönlich.',
    'Sie sprechen mit dem Team, das baut – **live auf Englisch, schriftlich auch auf Deutsch**, in Köln auch persönlich.',
  ],
  [
    'You talk to the team that builds it – in **German or English**, and in person in Cologne.',
    'You talk to the team that builds it – **live in English, in writing in German too**, and in person in Cologne.',
  ],
])

/** The FAQ answer is rich text: the pieces of its paragraph, where every second one is bold. */
export const workingLanguageAnswers = [
  [
    ['Ja. Wir arbeiten auf ', 'Deutsch und Englisch', ' – und auf Wunsch wird auch Ihre Website oder Ihr Shop zweisprachig.'],
    ['Gespräche führen wir ', 'auf Englisch', ', schriftlich geht es ', 'auch auf Deutsch', '. Ihre Website oder Ihr Shop kann auf Wunsch zweisprachig sein.'],
  ],
  [
    ['Yes. We work in ', 'German and English', ' – and if you like, your website or shop can be bilingual, too.'],
    ['We hold calls and meetings ', 'in English', ', and you can write to us ', 'in German too', '. If you like, your website or shop can be bilingual.'],
  ],
] as const

type Row = Record<string, unknown>

const newPieces = (rows: unknown[]): unknown[] | undefined => {
  const texts = rows.map((row) => (row as Row | null)?.text)
  const found = workingLanguageAnswers.find(
    ([old]) => old.length === texts.length && old.every((text, index) => text === texts[index]),
  )
  return found?.[1].map((text, index) => ({ ...(rows[index % 2] as Row), text }))
}

/** The same value with the current wording, or the value itself when nothing in it matches. */
export function toWorkingLanguage<T>(value: T): T {
  if (typeof value === 'string') return (workingLanguageTexts.get(value) ?? value) as T
  if (!value || typeof value !== 'object') return value
  if (Array.isArray(value)) {
    const pieces = newPieces(value)
    if (pieces) return pieces as T
    const next = value.map(toWorkingLanguage)
    return (next.some((item, index) => item !== value[index]) ? next : value) as T
  }
  const entries = Object.entries(value).map(([key, item]) => [key, toWorkingLanguage(item)] as const)
  return entries.some(([key, item]) => item !== (value as Row)[key]) ? (Object.fromEntries(entries) as T) : value
}
