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
 * med·today and patients·today belong to art tempi, where our lead developer works in the team.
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
  {
    title: 'med·today',
    filename: 'rheino-portfolio-medtoday.webp',
    stack: 'Angular, Next.js, Payload CMS, PostgreSQL, AWS',
    url: 'https://medtoday.de',
    de: {
      category: 'Plattform für ärztliche Fortbildung',
      status: 'Live · neue Version in Arbeit',
      role: 'Lead-Entwicklung im Team von art tempi',
      description:
        'med·today bringt Ärztinnen und Ärzten die wichtigsten Ergebnisse großer Fachkongresse – als Videos, Fortbildungen mit CME-Punkten und Live-Formate. Unser Lead-Entwickler arbeitet im Team von art tempi an der Plattform und baut ihre neue Version mit Next.js und Payload CMS.',
      features: [
        'Kongressberichte, Videos und Fortbildungen mit CME-Punkten',
        'Live-Streams mit Chat und Teilnahmebescheinigung',
        'Schnelle Suche über alle Inhalte',
        'KI-Zusammenfassungen und Transkripte für Dokumente und Videos',
        'Getrennte Logins für Fachpublikum und Redaktion',
        'Deutsch und Englisch',
      ],
      alt: 'Startseite von med·today mit dem Kongressbericht „ASH today“ und anstehenden Fortbildungen',
    },
    en: {
      category: 'Medical education platform',
      status: 'Live · new version in progress',
      role: 'Lead development in the art tempi team',
      description:
        'med·today brings doctors the key results of major medical congresses – as videos, CME-accredited courses and live formats. Our lead developer works on the platform in the art tempi team and is building its new version with Next.js and Payload CMS.',
      features: [
        'Congress reports, videos and CME-accredited courses',
        'Live streams with chat and attendance certificates',
        'Fast search across all content',
        'AI summaries and transcripts for documents and videos',
        'Separate logins for medical professionals and editors',
        'German and English',
      ],
      alt: 'med·today home page with the “ASH today” congress report and upcoming courses',
    },
  },
  {
    title: 'patients·today',
    filename: 'rheino-portfolio-patientstoday.webp',
    stack: 'Next.js, Payload CMS, PostgreSQL',
    url: 'https://patientstoday.de',
    de: {
      category: 'Krebsforschung für Patienten',
      status: 'Neue Version in Arbeit',
      role: 'Lead-Entwicklung im Team von art tempi',
      description:
        'patients·today erklärt Patientinnen und Patienten die Ergebnisse großer Krebskongresse – verständlich, auf Augenhöhe und zum Nachschauen. Unser Lead-Entwickler baut im Team von art tempi die neue Website, auf derselben Technik wie med·today. Der Screenshot zeigt die neue Version, der Link führt zur aktuellen Website.',
      features: [
        'Videos mit Fachleuten und Patientenvertretungen',
        'Erkrankungen, Lexikon und Studiensuche',
        'Helles und dunkles Design',
        'Deutsch und Englisch',
      ],
      alt: 'Startseite der neuen patients·today-Website mit dem Titel „Krebsforschung, die man versteht.“',
    },
    en: {
      category: 'Cancer research for patients',
      status: 'New version in progress',
      role: 'Lead development in the art tempi team',
      description:
        'patients·today explains the results of major cancer congresses to patients – clearly, as equals and to watch whenever they like. Our lead developer is building the new website in the art tempi team, on the same technology as med·today. The screenshot shows the new version; the link opens the current website.',
      features: [
        'Videos with experts and patient advocates',
        'Conditions, glossary and clinical trial search',
        'Light and dark design',
        'German and English',
      ],
      alt: 'Home page of the new patients·today website with the headline “Krebsforschung, die man versteht.”',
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
 * `projects` defaults to the three projects of migration 20261219_002000; the seed passes today's list.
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
