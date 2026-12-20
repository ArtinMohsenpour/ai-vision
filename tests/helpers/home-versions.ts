import { sql } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'

/**
 * Browser tests that autosave the `home` global write through the running site into the shared
 * dev database. Home keeps at most 25 versions, so every version a test adds would push one of
 * the editor's oldest versions out for good. This copies every row of Home's version tables
 * (`_home_v` and its child tables) before the test and puts exactly those rows back afterwards.
 * Draft saves never change the published `home` row, so that row needs no copy.
 */
export async function homeVersionsSnapshot(payload: Payload) {
  const db = payload.db.drizzle
  const tables = (
    await db.execute(sql`
      SELECT table_name AS name FROM information_schema.tables
      WHERE table_schema = current_schema() AND table_name LIKE '\\_home\\_v%'`)
  ).rows.map((row) => String(row.name))
  const references = (
    await db.execute(sql`
      SELECT conrelid::regclass::text AS child, confrelid::regclass::text AS parent
      FROM pg_constraint WHERE contype = 'f'`)
  ).rows.map((row) => ({ child: String(row.child), parent: String(row.parent) }))

  // Parents before children, so each row's foreign keys exist when it is inserted.
  const ordered: string[] = []
  while (ordered.length < tables.length) {
    const next = tables.filter(
      (table) =>
        !ordered.includes(table) &&
        references.every(
          ({ child, parent }) =>
            child !== table ||
            parent === table ||
            !tables.includes(parent) ||
            ordered.includes(parent),
        ),
    )
    if (next.length === 0) throw new Error('Home version tables reference each other in a loop.')
    ordered.push(...next)
  }

  const rows = new Map<string, string>()
  for (const table of ordered) {
    const result = await db.execute(
      sql`SELECT COALESCE(json_agg(t), '[]'::json)::text AS rows FROM ${sql.identifier(table)} t`,
    )
    rows.set(table, String(result.rows[0]?.rows ?? '[]'))
  }

  return {
    async restore() {
      await db.transaction(async (tx) => {
        // Child tables follow by ON DELETE CASCADE.
        await tx.execute(sql`DELETE FROM _home_v`)
        for (const table of ordered) {
          await tx.execute(
            sql`INSERT INTO ${sql.identifier(table)}
                SELECT * FROM json_populate_recordset(NULL::${sql.identifier(table)}, ${rows.get(table)}::json)`,
          )
        }
      })
    },
  }
}
