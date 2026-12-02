import { fileURLToPath } from 'node:url'
import type { Payload, PayloadRequest } from 'payload'
import { ensureServiceHighlightMedia } from './service-highlight-media'

const work = [
  {
    title: 'Takt',
    artwork: 'internal-tools',
    film: true,
    de: {
      category: 'Team-Dashboard',
      description:
        'Beispiel für einen gemeinsamen Arbeitsplatz. Ein Team überblickt offene Aufgaben, Prioritäten und den nächsten Übergabetermin in einer Ansicht.',
    },
    en: {
      category: 'Team dashboard',
      description:
        'A sample team workspace that brings open tasks, priorities and the next handover together in one view.',
    },
  },
  {
    title: 'Luma',
    artwork: 'appointment-booking',
    film: false,
    de: {
      category: 'Terminbuchung',
      description:
        'Beispiel für die Website eines Studios. Gäste wählen eine Behandlung, vergleichen freie Zeiten und buchen ihren Besuch.',
    },
    en: {
      category: 'Booking website',
      description:
        'A sample studio website where guests choose a treatment, compare available times and book their visit.',
    },
  },
  {
    title: 'Raster',
    artwork: 'custom-web-apps',
    film: true,
    de: {
      category: 'Kundenportal',
      description:
        'Beispiel für ein Projektportal. Kunden finden die aktuellen Entwürfe, prüfen Varianten und geben Feedback an ihr Designteam.',
    },
    en: {
      category: 'Client portal',
      description:
        'A sample project portal where clients review current designs, compare variations and leave feedback for their design team.',
    },
  },
]

async function importFilm(
  payload: Payload,
  artwork: string,
  de: string,
  en: string,
  req?: PayloadRequest,
) {
  const filename = `rheino-highlight-${artwork}.mp4`
  const existing = await payload.find({
    collection: 'media',
    where: { filename: { equals: filename } },
    depth: 0,
    limit: 1,
    req,
  })
  if (existing.docs.length) return existing.docs[0].id
  const film = await payload.create({
    collection: 'media',
    locale: 'de',
    data: { alt: de },
    depth: 0,
    req,
    filePath: fileURLToPath(
      new URL('../../../public/service-highlights/' + filename, import.meta.url),
    ),
  })
  await payload.update({
    collection: 'media',
    id: film.id,
    locale: 'en',
    data: { alt: en },
    depth: 0,
    req,
  })
  return film.id
}

export async function portfolioFilmSamples(payload: Payload, req?: PayloadRequest) {
  const covers = await ensureServiceHighlightMedia(
    payload,
    req,
    work.map((project) => ({
      slug: 'portfolio',
      de: project.de.category,
      en: project.en.category,
      filename: `rheino-highlight-${project.artwork}.webp`,
    })),
  )
  const projects = []
  for (const [index, project] of work.entries()) {
    const video = project.film
      ? await importFilm(
          payload,
          project.artwork,
          project.de.description,
          project.en.description,
          req,
        )
      : null
    projects.push({
      title: project.title,
      de: project.de,
      en: project.en,
      image: covers[index].mediaId,
      video,
    })
  }
  const formaVideo = await importFilm(
    payload,
    'shop-product-variants',
    'Animierte Vorschau der Keramiktassen von Forma.',
    'Animated preview of the Forma ceramics collection.',
    req,
  )
  return { formaVideo, projects }
}
