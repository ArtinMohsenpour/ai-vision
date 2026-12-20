import { sql, type MigrateUpArgs } from '@payloadcms/db-postgres'

import { ensureServiceHighlightMedia } from './data/service-highlight-media'
import { isEmptyWebsite } from './data/empty-website'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  if (await isEmptyWebsite(db)) return // a new database: `pnpm content:seed` writes the content
  const images = await ensureServiceHighlightMedia(payload, req)

  // Match by the existing bilingual copy so a reordered list keeps the correct illustration.
  // Backfill saved drafts and versions directly so this never publishes or rewrites a service.
  await db.execute(sql`
    WITH artwork AS (
      SELECT * FROM jsonb_to_recordset(${JSON.stringify(images)}::jsonb)
        AS items(slug text, de text, en text, "mediaId" integer)
    ), published AS (
      UPDATE services_hero_features AS feature
      SET image_id = artwork."mediaId"
      FROM services AS service JOIN artwork USING (slug)
      WHERE feature._parent_id = service.id AND feature.image_id IS NULL
        AND EXISTS (
          SELECT 1 FROM services_hero_features_locales AS copy
          WHERE copy._parent_id = feature.id
            AND lower(trim(copy.label)) = lower(CASE copy._locale WHEN 'de' THEN artwork.de ELSE artwork.en END)
        )
    )
    UPDATE _services_v_version_hero_features AS feature
    SET image_id = artwork."mediaId"
    FROM _services_v AS version JOIN artwork ON version.version_slug = artwork.slug
    WHERE feature._parent_id = version.id AND feature.image_id IS NULL
      AND EXISTS (
        SELECT 1 FROM _services_v_version_hero_features_locales AS copy
        WHERE copy._parent_id = feature.id
          AND lower(trim(copy.label)) = lower(CASE copy._locale WHEN 'de' THEN artwork.de ELSE artwork.en END)
      );
  `)
}

export async function down(): Promise<void> {
  // Keep illustrations and assignments because editors may already be using them.
}
