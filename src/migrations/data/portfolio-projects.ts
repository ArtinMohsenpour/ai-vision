import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Payload, PayloadRequest } from 'payload'

import { forgetEarlierUpload } from '../../lib/media-storage'

type Copy = {
  /** This language's title, when it differs from `title`. */
  title?: string
  category: string
  status: string
  role: string
  description: string
  features: string[]
  /** Alt text of the screenshot. */
  alt: string
}

export type PortfolioProject = { title: string; filename: string; stack: string; url?: string; de: Copy; en: Copy }

/**
 * Real work for the home portfolio. Only show work Rheino may show and state its part honestly:
 * Work done for an employer stays out unless the employer has agreed to it.
 * Himmel Studio has no link yet: himmelstudio.de belongs to someone else.
 */
export const portfolioProjects: PortfolioProject[] = [
  {
    title: 'Himmel Studio',
    filename: 'rheino-portfolio-himmel-studio.webp',
    stack: 'Next.js, Payload CMS, PostgreSQL',
    de: {
      category: 'Website für ein Medienstudio',
      status: 'Neu',
      role: 'Konzept, Design und Entwicklung',
      description:
        'Portfolio- und Anfrage-Website für ein Kölner Studio für Produktfotografie und KI-Werbung. Große Konzeptanzeigen in 4K zeigen, was das Studio kann – Marken und Onlineshops schicken ihre Projektanfrage direkt über die Seite.',
      features: [
        'Galerie mit 4K-Konzeptanzeigen und Pause-Taste',
        'Projektanfrage mit Spam-Schutz',
        'Ohne Cookie-Banner: keine Tracker, Schriften lokal',
        'Deutsch und Englisch, mit SEO für beide Sprachen',
        'Leistungen, Preise und Projekte selbst pflegen',
      ],
      alt: 'Startseite von Himmel Studio mit dem Titel „Produkte im Fokus.“ und einer Konzeptanzeige',
    },
    en: {
      category: 'Website for a media studio',
      status: 'New',
      role: 'Concept, design and development',
      description:
        'A portfolio and inquiry website for a Cologne studio for product photography and AI advertising. Large 4K concept ads show what the studio can do, and brands and online shops send their project inquiry straight from the site.',
      features: [
        'Gallery of 4K concept ads with a pause button',
        'Project inquiry form with spam protection',
        'No cookie banner: no trackers, fonts served locally',
        'German and English, with SEO for both languages',
        'Services, prices and projects edited in the CMS',
      ],
      alt: 'Himmel Studio home page with the headline “Produkte im Fokus.” and a concept ad',
    },
  },
]

const assets = fileURLToPath(new URL('../assets/portfolio/', import.meta.url))

/** Imports the screenshots through Payload (normal media volume and sizes) and returns their ids by filename. */
async function ensureScreenshots(payload: Payload, req: PayloadRequest | undefined, projects: PortfolioProject[]) {
  const ids = new Map<string, number>()
  for (const project of projects) {
    const { docs } = await payload.find({
      collection: 'media',
      where: { filename: { equals: project.filename } },
      limit: 1,
      depth: 0,
      req,
    })
    let id = docs[0]?.id
    if (id === undefined) {
      forgetEarlierUpload(req)
      const image = await payload.create({
        collection: 'media',
        locale: 'de',
        depth: 0,
        data: { alt: project.de.alt },
        filePath: join(assets, project.filename),
        // Reuse the reserved filename if an earlier migration rolled back after writing the file.
        overwriteExistingFiles: true,
        req,
      })
      id = image.id
      await payload.update({ collection: 'media', id, locale: 'en', depth: 0, data: { alt: project.en.alt }, req })
    }
    ids.set(project.filename, id)
  }
  return ids
}

/**
 * The home `projects` rows for one language. Pass the German rows' ids to the English write.
 * `projects` defaults to the project of migration 20261219_002000; the seed passes today's list.
 */
export async function portfolioRows(payload: Payload, req?: PayloadRequest, projects = portfolioProjects) {
  const screenshots = await ensureScreenshots(payload, req, projects)
  return (locale: 'de' | 'en') =>
    projects.map((project) => {
      const copy = project[locale]
      return {
        title: copy.title ?? project.title,
        category: copy.category,
        status: copy.status,
        image: screenshots.get(project.filename),
        video: null,
        role: copy.role,
        description: copy.description,
        features: copy.features.map((text) => ({ text })),
        stack: project.stack,
        url: project.url ?? null,
      }
    })
}
