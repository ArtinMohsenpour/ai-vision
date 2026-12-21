import { randomBytes } from 'node:crypto'
import type { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres'

import { withRowIds } from '../../scripts/seed/row-ids'
import { homePortfolio, taxful } from './data/home-portfolio'
import { portfolioRows } from './data/portfolio-projects'
import { isEmptyWebsite } from './data/empty-website'

type Row = Record<string, unknown>

/**
 * Adds Taxful to the home portfolio, and any other project of today's list (src/migrations/data/
 * home-portfolio.ts) the published list is missing. A database that was seeded after
 * 20261219_143000 ran has no enquiry assistant, because that migration skipped the empty database
 * and the seed did not have it yet; this adds it there too. Each missing project goes to its place
 * in today's list (or the end), German first, then English on the same row. Skips a home page with
 * a pending draft, so edits stay as they are.
 */
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  if (await isEmptyWebsite(db)) return // a new database: `pnpm content:seed` writes the content
  const home = await payload.findGlobal({ slug: 'home', locale: 'de', fallbackLocale: false, depth: 0, draft: true, req })
  const rows = (home.projects ?? []) as Row[]
  if (home._status !== 'published') return
  const titles = new Set(rows.map(({ title }) => title))
  const missing = homePortfolio.filter(({ title }) => !titles.has(title))
  if (missing.length === 0) return

  const build = await portfolioRows(payload, req, missing)
  const [germanRows, englishRows] = [build('de'), build('en')]
  // One id per project for both languages: the English update must hit the row the German one created.
  const ids = missing.map(() => randomBytes(12).toString('hex'))
  const german = [...rows]
  missing.forEach((project, index) => {
    german.splice(Math.min(homePortfolio.indexOf(project), german.length), 0, { ...germanRows[index], id: ids[index] })
  })
  await payload.updateGlobal({ slug: 'home', locale: 'de', req, data: { projects: german, _status: 'published' } as never })

  const saved = await payload.findGlobal({ slug: 'home', locale: 'de', depth: 0, draft: true, req })
  const english = await payload.findGlobal({ slug: 'home', locale: 'en', fallbackLocale: false, depth: 0, draft: true, req })
  const englishById = new Map(((english.projects ?? []) as Row[]).map((project) => [project.id, project]))
  const projects = ((saved.projects ?? []) as Row[]).map((project) => {
    const index = ids.indexOf(project.id as string)
    return index >= 0 ? withRowIds(project, { ...englishRows[index], id: project.id }) : (englishById.get(project.id) ?? project)
  })
  await payload.updateGlobal({ slug: 'home', locale: 'en', req, data: { projects, _status: 'published' } as never })
}

/** Removes Taxful again while the published list still has it. Its screenshot stays in Media. */
export async function down({ payload, req }: MigrateDownArgs): Promise<void> {
  const home = await payload.findGlobal({ slug: 'home', locale: 'de', fallbackLocale: false, depth: 0, draft: true, req })
  const rows = (home.projects ?? []) as Row[]
  if (home._status !== 'published' || !rows.some(({ title }) => title === taxful.title)) return
  await payload.updateGlobal({
    slug: 'home',
    locale: 'de',
    req,
    data: { projects: rows.filter(({ title }) => title !== taxful.title), _status: 'published' } as never,
  })
}
