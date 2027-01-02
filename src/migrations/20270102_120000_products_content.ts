import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

import { productsOverviewData } from '../../scripts/seed/products'
import { publishProducts } from '../../scripts/seed/publish-products'
import { withRowIds } from '../../scripts/seed/row-ids'
import type { Footer, Navbar } from '../payload-types'
import { isEmptyWebsite } from './data/empty-website'

type Locale = 'de' | 'en'
type Args = Pick<MigrateUpArgs, 'payload' | 'req'>
type Link = { page?: string | null } | null | undefined

const MAX_MENU_ITEMS = 8
const LABEL = { de: 'Produkte', en: 'Products' }
const PAGE = 'products-overview'
const overviewLink = { type: 'internal' as const, page: PAGE as typeof PAGE, newTab: false }

/** The menu with "Products" right after the services, or null when it has no place there. */
function menuWithProducts(navbar: Navbar, locale: Locale) {
  const items = navbar.items ?? []
  const leadsTo = (page: string) => (item: (typeof items)[number]) =>
    [item.link, ...(item.children ?? []).map(({ link }) => link)].some((link: Link) => link?.page === page)
  const services = items.findIndex(leadsTo('services-overview'))
  if (services < 0 || items.length >= MAX_MENU_ITEMS || items.some(leadsTo(PAGE))) return null
  const item = { label: LABEL[locale], type: 'link' as const, appearance: 'link' as const, link: overviewLink }
  return { items: [...items.slice(0, services + 1), item, ...items.slice(services + 1)] }
}

/** The footer with "Products" before the prices, or null when it has no place there. */
function footerWithProducts(footer: Footer, locale: Locale) {
  let added = false
  const columns = footer.columns?.map((column) => {
    const links = column.links ?? []
    const at = links.findIndex(({ link }) => (link as Link)?.page === 'pricing')
    if (added || at < 0 || links.some(({ link }) => (link as Link)?.page === PAGE)) return column
    added = true
    return {
      ...column,
      links: [...links.slice(0, at), { label: LABEL[locale], link: overviewLink }, ...links.slice(at)],
    }
  })
  return added ? { columns } : null
}

/** Adds the overview to the menu and the footer, unless somebody is working on them. */
async function addLinks({ payload, req }: Args) {
  const build = { navbar: menuWithProducts, footer: footerWithProducts }
  for (const slug of ['navbar', 'footer'] as const) {
    const load = (locale: Locale) =>
      payload.findGlobal({ slug, locale, fallbackLocale: false, depth: 0, draft: true, req })
    const [german, english] = [await load('de'), await load('en')]
    const change = build[slug] as (doc: unknown, locale: Locale) => object | null
    const [de, en] = [change(german, 'de'), change(english, 'en')]
    if (!de || !en || german._status !== 'published') {
      payload.logger.warn(`Did not add the products to ${slug}: add the link by hand in the admin.`)
      continue
    }
    const saved = await payload.updateGlobal({
      slug,
      locale: 'de',
      depth: 0,
      req,
      data: { ...de, _status: 'published' } as never,
    })
    // Rows are shared: the English update names the same new row.
    await payload.updateGlobal({
      slug,
      locale: 'en',
      req,
      data: { ...(withRowIds(saved, en) as object), _status: 'published' } as never,
    })
  }
}

/** Publishes the first products and their overview, and links it in the menu and the footer. */
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  if (await isEmptyWebsite(db)) return // a new database: `pnpm content:seed` writes the content
  await publishProducts(payload, req)
  for (const locale of ['de', 'en'] as const)
    await payload.updateGlobal({
      slug: PAGE,
      locale,
      req,
      data: { ...productsOverviewData(locale), _status: 'published' } as never,
    })
  await addLinks({ payload, req })
}

/**
 * Takes the links out of the menu and the footer again, so no empty entry stays behind. Undoing the
 * schema migration before this one removes the pages themselves.
 */
export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DELETE FROM "navbar_items" WHERE "link_page" = 'products-overview';
    DELETE FROM "_navbar_v_version_items" WHERE "link_page" = 'products-overview';
    DELETE FROM "footer_columns_links" WHERE "link_page" = 'products-overview';
    DELETE FROM "_footer_v_version_columns_links" WHERE "link_page" = 'products-overview';`)
}
