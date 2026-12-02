import type { Payload, PayloadRequest } from 'payload'
import { ensureServiceHighlightMedia } from './service-highlight-media'

const samples = [
  {
    title: 'Forma',
    artwork: 'shop-product-variants',
    de: { category: 'Onlineshop', description: 'Beispielprojekt für einen Keramikshop. Formen und Glasuren stehen im Mittelpunkt, vom ersten Stöbern bis zur Auswahl der Lieblingstasse.' },
    en: { category: 'Online store', description: 'A sample ceramics shop built around shape and glaze, from browsing the collection to choosing a favourite cup.' },
  },
  {
    title: 'Veedel',
    artwork: 'local-search',
    de: { category: 'Stadtführer', description: 'Beispielprojekt für einen digitalen Stadtführer. Kleine Läden, Cafés und Werkstätten lassen sich Viertel für Viertel entdecken.' },
    en: { category: 'City guide', description: 'A sample neighbourhood guide for discovering independent shops, cafés and workshops, one street at a time.' },
  },
  {
    title: 'Echo',
    artwork: 'answers-real-questions',
    de: { category: 'KI-Assistent', description: 'Beispielprojekt für einen Chat-Assistenten. Besucher stellen eine Frage, lesen eine kurze Antwort und können direkt zur passenden Seite wechseln.' },
    en: { category: 'AI assistant', description: 'A sample conversational assistant. Visitors can ask a question, read a short answer and open the page that explains it in more detail.' },
  },
]

export async function portfolioSamples(payload: Payload, req?: PayloadRequest) {
  const images = await ensureServiceHighlightMedia(payload, req, samples.map((sample) => ({
    slug: 'portfolio',
    filename: `rheino-highlight-${sample.artwork}.webp`,
    de: sample.de.category,
    en: sample.en.category,
  })))
  return samples.map((sample, index) => ({
    title: sample.title, image: images[index].mediaId, de: sample.de, en: sample.en,
  }))
}
