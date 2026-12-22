export const AI_START_SLUG = 'ki-einstieg' as const

/** One still and matching hover loop per part of the AI starter package, shared by both locales. */
export const aiStartHighlights = [
  ['Workshop zu Ihren Abläufen', 'Workshop on how you work', 'technical-seo-review'],
  ['Bis zu drei passende KI-Einsätze', 'Up to three AI uses that fit', 'ai-search-visibility'],
  ['Schulung für Ihr Team', 'Training for your team', 'documented-workflows'],
  ['Klare KI-Regeln', 'Clear AI rules', 'e-invoice-approve'],
  ['Plan mit Kosten', 'A plan with costs', 'map-listings'],
  ['Unterlagen auf Deutsch und Englisch', 'Documents in German and English', 'own-information'],
].map(([de, en, artwork]) => ({
  slug: AI_START_SLUG,
  de,
  en,
  filename: `rheino-highlight-${artwork}.webp`,
}))
