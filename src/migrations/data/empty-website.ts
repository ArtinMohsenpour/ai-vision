import { sql, type MigrateUpArgs } from '@payloadcms/db-postgres'

/**
 * True on a new, empty database: no page, service, footer or media exists yet.
 *
 * Content migrations (the ones that update starter content through the Local API or by SQL) skip
 * themselves then. The Local API always uses today's schema, so on a database that is still
 * being migrated from zero it would query tables that later migrations create, and there is no
 * content to update anyway: `pnpm content:seed` writes today's starter content after
 * `pnpm payload migrate`. On an existing database these migrations ran long ago and never run
 * again, so this changes nothing there.
 */
export async function isEmptyWebsite(db: MigrateUpArgs['db']): Promise<boolean> {
  const { rows } = await db.execute(sql`
    SELECT NOT EXISTS (SELECT 1 FROM "home")
       AND NOT EXISTS (SELECT 1 FROM "services")
       AND NOT EXISTS (SELECT 1 FROM "footer")
       AND NOT EXISTS (SELECT 1 FROM "media") AS "empty"
  `)
  return rows[0]?.empty === true
}
