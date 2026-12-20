import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres'
import type { Payload, PayloadRequest } from 'payload'

import { withRowIds } from '../../scripts/seed/row-ids'
import { isEmptyWebsite } from './data/empty-website'

type Row = Record<string, unknown>

const assets = fileURLToPath(new URL('./assets/portfolio/', import.meta.url))
const filename = 'rheino-portfolio-enquiry-assistant.webp'
/** Its place in the list: third, after Himmel Studio and med·today. */
const POSITION = 2
const STACK = 'n8n, Google Gemini, Next.js, Payload CMS, PostgreSQL'

/*
 * Rheino's own n8n enquiry assistant (docs/superpowers/specs/2026-12-19-enquiry-assistant-design.md).
 * Claims stay provable: it runs in Rheino's own contact and quote forms; the screenshot shows a
 * sample enquiry in the admin with the draft n8n wrote for it.
 */
const copy = {
  de: {
    title: 'KI-Anfrage-Assistent',
    category: 'Automatisierung mit n8n und KI',
    status: 'Bei uns im Einsatz',
    role: 'Eigenes Projekt: Konzept, Entwicklung und Betrieb',
    description:
      'Wenn jemand unser Kontaktformular oder eine Angebotsanfrage abschickt, übernimmt ein n8n-Workflow den ersten Schritt: Er ordnet die Anfrage einer Leistung zu, erkennt Dringendes und schreibt einen Antwortentwurf in der Sprache der Anfrage. Nach wenigen Sekunden liegt der Entwurf im Admin-Bereich, nur für uns sichtbar. Wir prüfen ihn, passen ihn an und senden selbst – automatisch verschickt wird nichts. Wir nutzen den Assistenten in unseren eigenen Kontaktformularen; dasselbe Muster bauen wir für Unternehmen, die viele Anfragen per Formular oder E-Mail bekommen. Der Screenshot zeigt eine Beispielanfrage.',
    features: [
      'Antwortentwurf auf Deutsch oder Englisch, nur im Admin sichtbar',
      'Einordnung nach Leistung und Dringlichkeit',
      'Name, E-Mail und Firma gehen nicht an die KI',
      'Anfragen kommen auch an, wenn n8n oder die KI ausfällt',
      'Hinweis per E-Mail mit Link zur Anfrage',
      'Tageslimit gegen unerwartete KI-Kosten',
    ],
    alt: 'Admin-Ansicht der Kontaktanfrage einer Bäckerei mit dem KI-Antwortentwurf aus n8n',
  },
  en: {
    title: 'AI enquiry assistant',
    category: 'Automation with n8n and AI',
    status: 'In use at Rheino',
    role: 'Our own project: concept, development and operation',
    description:
      'When someone sends our contact form or a quote request, an n8n workflow takes the first step: it matches the enquiry to a service, spots urgent ones and writes a reply draft in the enquiry’s language. A few seconds later the draft is in the admin, visible only to us. We check it, adjust it and send the reply ourselves – nothing goes out automatically. We use the assistant in our own contact forms, and we build the same pattern for businesses that receive many enquiries by form or email. The screenshot shows a sample enquiry.',
    features: [
      'Reply draft in German or English, visible only in the admin',
      'Sorted by service and urgency',
      'Name, email and company never go to the AI',
      'Enquiries still arrive if n8n or the AI fails',
      'Email notice with a link to the enquiry',
      'Daily limit against unexpected AI costs',
    ],
    alt: 'Admin view of a bakery’s contact enquiry with the AI reply draft from n8n',
  },
}

const row = (locale: 'de' | 'en', image: number, id: string): Row => {
  const text = copy[locale]
  return {
    id,
    title: text.title,
    category: text.category,
    status: text.status,
    image,
    video: null,
    role: text.role,
    description: text.description,
    features: text.features.map((value) => ({ text: value })),
    stack: STACK,
    url: null,
  }
}

async function ensureScreenshot(payload: Payload, req: PayloadRequest): Promise<number> {
  const { docs } = await payload.find({
    collection: 'media',
    where: { filename: { equals: filename } },
    limit: 1,
    depth: 0,
    req,
  })
  if (docs[0]) return docs[0].id
  const image = await payload.create({
    collection: 'media',
    locale: 'de',
    depth: 0,
    data: { alt: copy.de.alt },
    filePath: join(assets, filename),
    overwriteExistingFiles: true,
    req,
  })
  await payload.update({ collection: 'media', id: image.id, locale: 'en', depth: 0, data: { alt: copy.en.alt }, req })
  return image.id
}

/**
 * Adds the project as the third home portfolio entry, German first, then English on the same row.
 * Skips a home page with a pending draft or a list that already has it, so edits stay as they are.
 */
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  if (await isEmptyWebsite(db)) return // a new database: `pnpm content:seed` writes the content
  const home = await payload.findGlobal({ slug: 'home', locale: 'de', fallbackLocale: false, depth: 0, draft: true, req })
  const rows = (home.projects ?? []) as Row[]
  if (home._status !== 'published' || rows.some(({ title }) => title === copy.de.title)) return

  const image = await ensureScreenshot(payload, req)
  const index = Math.min(POSITION, rows.length)
  // One id for both languages: the English update must hit the row the German one created.
  const id = randomBytes(12).toString('hex')
  const german = [...rows]
  german.splice(index, 0, row('de', image, id))
  await payload.updateGlobal({ slug: 'home', locale: 'de', req, data: { projects: german, _status: 'published' } as never })

  const saved = await payload.findGlobal({ slug: 'home', locale: 'de', depth: 0, draft: true, req })
  const english = await payload.findGlobal({ slug: 'home', locale: 'en', fallbackLocale: false, depth: 0, draft: true, req })
  const englishById = new Map(((english.projects ?? []) as Row[]).map((project) => [project.id, project]))
  const savedRows = (saved.projects ?? []) as Row[]
  const projects = savedRows.map((project) =>
    project.id === id ? withRowIds(project, row('en', image, id)) : (englishById.get(project.id) ?? project),
  )
  await payload.updateGlobal({ slug: 'home', locale: 'en', req, data: { projects, _status: 'published' } as never })
}

/** Removes the project again while the published list still has it. The screenshot stays in Media. */
export async function down({ payload, req }: MigrateDownArgs): Promise<void> {
  const home = await payload.findGlobal({ slug: 'home', locale: 'de', fallbackLocale: false, depth: 0, draft: true, req })
  const rows = (home.projects ?? []) as Row[]
  if (home._status !== 'published' || !rows.some(({ title }) => title === copy.de.title)) return
  await payload.updateGlobal({
    slug: 'home',
    locale: 'de',
    req,
    data: { projects: rows.filter(({ title }) => title !== copy.de.title), _status: 'published' } as never,
  })
}
