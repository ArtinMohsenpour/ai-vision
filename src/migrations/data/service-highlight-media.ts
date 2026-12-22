import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Payload, PayloadRequest } from 'payload'

import { forgetEarlierUpload } from '../../lib/media-storage'

import { initialServiceHeroFeatures } from './service-hero-features'

// Each filename is paired with the corresponding bilingual label in the original seed.
const artwork = {
  'ki-telefon-und-chat-assistenten': [
    'around-the-clock',
    'phone-and-chat',
    'own-information',
    'appointment-booking',
    'callback-requests',
    'team-handoff',
  ],
  'ki-automatisierung': [
    'less-repetitive-work',
    'connects-tools',
    'data-transfers',
    'invoice-workflows',
    'self-hosting',
    'documented-workflows',
  ],
  websites: [
    'fast-loading',
    'built-for-phones',
    'search-friendly',
    'privacy-friendly',
    'readable-for-everyone',
    'grows-with-you',
  ],
  'seo-und-ki-suche': [
    'technical-seo-review',
    'google-visibility',
    'local-search',
    'map-listings',
    'answers-real-questions',
    'ai-search-visibility',
  ],
  'software-und-apps': [
    'custom-web-apps',
    'internal-tools',
    'integrations',
    'clear-project-scope',
    'delivery-in-stages',
    'maintenance-after-launch',
  ],
  web3: [
    'blockchain-consulting',
    'feasibility-assessment',
    'use-case-evaluation',
    'blockchain-applications',
    'individual-project-scope',
    'development-by-quote',
  ],
} satisfies Record<keyof typeof initialServiceHeroFeatures, string[]>

const assets = fileURLToPath(new URL('../assets/service-highlights/', import.meta.url))
/**
 * The original starter set, as the 20261125_163140 migration knows it. The phone and chat service has
 * since become the chat assistant with its own set (src/lib/website/chat-assistant-highlights.ts).
 */
export const serviceHighlights = Object.entries(initialServiceHeroFeatures).flatMap(([slug, labels]) =>
  labels.map(([de, en], index) => ({
    slug,
    de,
    en,
    filename: `rheino-highlight-${artwork[slug as keyof typeof artwork][index]}.webp`,
  })),
)

/** Import the bundled illustrations through Payload so they use the normal media volume and sizes. */
export async function ensureServiceHighlightMedia(
  payload: Payload,
  req?: PayloadRequest,
  entries: { slug: string; de: string; en: string; filename: string }[] = serviceHighlights,
) {
  const { docs } = await payload.find({
    collection: 'media',
    where: { filename: { in: entries.map(({ filename }) => filename) } },
    limit: entries.length,
    depth: 0,
    select: { filename: true },
    req,
  })
  const existing = new Map(docs.map(({ filename, id }) => [filename, id]))
  const imported = []

  for (const highlight of entries) {
    const { de, en, filename } = highlight
    let mediaId = existing.get(filename)
    if (mediaId === undefined) {
      forgetEarlierUpload(req)
      const image = await payload.create({
        collection: 'media',
        depth: 0,
        locale: 'de',
        data: { alt: `Illustration zu „${de}“` },
        filePath: join(assets, filename),
        // Reuse the reserved filename if an earlier migration rolled back after writing the file.
        overwriteExistingFiles: true,
        req,
      })
      mediaId = image.id
      await payload.update({
        collection: 'media',
        id: mediaId,
        depth: 0,
        locale: 'en',
        data: { alt: `Illustration for “${en}”` },
        req,
      })
    }
    imported.push({ ...highlight, mediaId })
  }

  return imported
}
