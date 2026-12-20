import type { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres'

import { withRowIds } from '../../scripts/seed/row-ids'
import { portfolioFilmSamples } from './data/portfolio-film-samples'
import { portfolioProjects, portfolioRows } from './data/portfolio-projects'
import { portfolioSamples } from './data/portfolio-samples'
import { isEmptyWebsite } from './data/empty-website'

type Args = Pick<MigrateUpArgs, 'payload' | 'req'>
type Row = Record<string, unknown>

const sampleTitles = new Set(['Forma', 'Veedel', 'Echo', 'Takt', 'Luma', 'Raster'])
const realTitles = portfolioProjects.map(({ title }) => title)

/**
 * Writes `rows` as the home portfolio when the published German list passes `matches`: German first,
 * then English on the same row ids (the rows are shared, their texts are localized). Pending drafts
 * and edited lists stay as they are. Each write keeps a restorable Payload version.
 */
async function replaceProjects(
  { payload, req }: Args,
  matches: (titles: string[]) => boolean,
  rows: (locale: 'de' | 'en') => Row[],
) {
  const home = await payload.findGlobal({ slug: 'home', locale: 'de', fallbackLocale: false, depth: 0, draft: true, req })
  const titles = (home.projects ?? []).map(({ title }) => title)
  if (home._status !== 'published' || !matches(titles)) return
  await payload.updateGlobal({ slug: 'home', locale: 'de', req, data: { projects: rows('de'), _status: 'published' } as never })
  const saved = await payload.findGlobal({ slug: 'home', locale: 'de', depth: 0, draft: true, req })
  await payload.updateGlobal({
    slug: 'home',
    locale: 'en',
    req,
    data: { projects: withRowIds(saved.projects, rows('en')), _status: 'published' } as never,
  })
}

/** Replaces the six sample projects with real work (Himmel Studio, med·today, patients·today). */
export async function up(args: MigrateUpArgs): Promise<void> {
  if (await isEmptyWebsite(args.db)) return // a new database: `pnpm content:seed` writes the content
  const rows = await portfolioRows(args.payload, args.req)
  await replaceProjects(args, (titles) => titles.length > 0 && titles.every((title) => sampleTitles.has(title)), rows)
}

/** Puts the sample projects back, as the seed wrote them, while the real list is unchanged. */
export async function down(args: MigrateDownArgs): Promise<void> {
  const { payload, req } = args
  const originals = await portfolioSamples(payload, req)
  const films = await portfolioFilmSamples(payload, req)
  const samples = [
    ...originals.map((project) => ({ ...project, video: project.title === 'Forma' ? films.formaVideo : null })),
    ...films.projects,
  ]
  await replaceProjects(
    args,
    (titles) => titles.join('|') === realTitles.join('|'),
    (locale) => samples.map(({ title, image, video, ...copy }) => ({ title, image, video, ...copy[locale] })),
  )
}
