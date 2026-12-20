import { type MigrateUpArgs, type MigrateDownArgs, sql } from '@payloadcms/db-postgres'

import { serviceData } from '../../scripts/seed/content'
import { E_INVOICE_SLUG, eInvoiceHighlights, eInvoiceSeed } from '../../scripts/seed/e-invoice'
import { publishSeedService } from '../../scripts/seed/publish-service'
import { updateInvoiceCatalogCopy } from './data/e-invoice-catalog'
import { ensureServiceHighlightMedia } from './data/service-highlight-media'
import { isEmptyWebsite } from './data/empty-website'

const seoSlug = 'seo-und-ki-suche'

async function addInvoiceLinks(db: MigrateUpArgs['db'], invoiceId: number, seoId: number) {
  for (const [table, parent, versions] of [
    ['navbar_items_children', 'navbar_items'],
    ['footer_columns_links', 'footer_columns'],
    ['_navbar_v_version_items_children', '_navbar_v_version_items', '_navbar_v'],
    ['_footer_v_version_columns_links', '_footer_v_version_columns', '_footer_v'],
  ]) {
    const links = sql.identifier(table)
    const key = sql.identifier(versions ? '_uuid' : 'id')
    const parentKey = versions ? sql`coalesce(parent._uuid, parent.id::text)` : sql`parent.id`
    const parentGroup = parent.replace(/^_(navbar|footer)_v_version_/, '$1_')
    const latest = versions
      ? sql`JOIN ${sql.identifier(versions)} version ON version.id = parent._parent_id AND version.latest`
      : sql``

    // Keep the SEO link, and update the latest version as well as the live menu so pending edits survive.
    await db.execute(sql`
      WITH targets AS (
        SELECT parent.id AS parent_id,
          min(link._order) FILTER (WHERE link.link_service_id = ${seoId}) AS position,
          substr(md5(${E_INVOICE_SLUG}::text || ${parentGroup}::text || ${parentKey}), 1, 24) AS row_id
        FROM ${sql.identifier(parent)} parent
        ${latest}
        JOIN ${links} link ON link._parent_id = parent.id
        GROUP BY parent.id
        HAVING bool_or(link.link_service_id = ${seoId})
          AND count(*) FILTER (WHERE link.link_service_id = ${invoiceId}) = 0
          AND count(*) < 12
      ), shifted AS (
        UPDATE ${links} link SET _order = link._order + 1
        FROM targets
        WHERE link._parent_id = targets.parent_id AND link._order >= targets.position
      ), added AS (
        INSERT INTO ${links} (_order, _parent_id, ${key}, link_type, link_service_id)
        SELECT position, parent_id, row_id, 'internal', ${invoiceId} FROM targets
        RETURNING id
      )
      INSERT INTO ${sql.identifier(`${table}_locales`)} (_parent_id, _locale, label)
      SELECT added.id, copy.locale::"_locales", copy.label
      FROM added CROSS JOIN (VALUES ('de', ${eInvoiceSeed.de.title}), ('en', ${eInvoiceSeed.en.title})) copy(locale, label);
    `)
  }
}

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "services" ADD COLUMN "active" boolean DEFAULT true;
    ALTER TABLE "_services_v" ADD COLUMN "version_active" boolean DEFAULT true;
  `)
  await db.execute(sql`UPDATE "services" SET "active" = false WHERE "slug" = ${seoSlug}`)
  await db.execute(
    sql`UPDATE "_services_v" SET "version_active" = false WHERE "version_slug" = ${seoSlug}`,
  )

  if (await isEmptyWebsite(db)) return // a new database: `pnpm content:seed` writes the content
  const { docs: existing, totalDocs } = await payload.find({
    collection: 'services',
    where: { slug: { in: [seoSlug, E_INVOICE_SLUG] } },
    limit: 2,
    depth: 0,
    req,
  })
  // On a fresh database the starter seed publishes the complete catalog and its navigation.
  if (!totalDocs && !(await payload.count({ collection: 'services', req })).totalDocs) return

  let invoice = existing.find(({ slug }) => slug === E_INVOICE_SLUG)
  if (!invoice) {
    const highlights = await ensureServiceHighlightMedia(payload, req, eInvoiceHighlights)
    invoice = await publishSeedService(
      payload,
      (locale, id) => ({
        ...serviceData(eInvoiceSeed, locale, id),
        heroFeatures: highlights.map(({ mediaId, [locale]: label }) => ({ label, image: mediaId })),
      }),
      req,
    )
  }
  const seo = existing.find(({ slug }) => slug === seoSlug)
  if (seo) {
    await addInvoiceLinks(db, invoice.id, seo.id)
    await updateInvoiceCatalogCopy(db, invoice.id, seo.id)
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  // Keep the new page and navigation links, which may have received editorial changes.
  await db.execute(sql`
    ALTER TABLE "services" DROP COLUMN "active";
    ALTER TABLE "_services_v" DROP COLUMN "version_active";
  `)
}
