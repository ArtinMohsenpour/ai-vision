import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'
import { portfolioFilmSamples } from './data/portfolio-film-samples'
import { isEmptyWebsite } from './data/empty-website'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "home_projects" ADD COLUMN "video_id" integer;
  ALTER TABLE "_home_v_version_projects" ADD COLUMN "video_id" integer;
  ALTER TABLE "home_projects" ADD CONSTRAINT "home_projects_video_id_media_id_fk" FOREIGN KEY ("video_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_home_v_version_projects" ADD CONSTRAINT "_home_v_version_projects_video_id_media_id_fk" FOREIGN KEY ("video_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "home_projects_video_idx" ON "home_projects" USING btree ("video_id");
  CREATE INDEX "_home_v_version_projects_video_idx" ON "_home_v_version_projects" USING btree ("video_id");`)

  if (await isEmptyWebsite(db)) return // a new database: `pnpm content:seed` writes the content
  const { formaVideo, projects } = await portfolioFilmSamples(payload, req)
  // Only attach the first film to the original Forma sample with its original cover.
  await db.execute(sql`
    WITH published AS (UPDATE home_projects p SET video_id = ${formaVideo}
      FROM media m, home_projects_locales l
      WHERE p.video_id IS NULL AND p.image_id = m.id AND m.filename = 'rheino-highlight-shop-product-variants.webp'
        AND l._parent_id = p.id AND l.title = 'Forma')
    UPDATE _home_v_version_projects p SET video_id = ${formaVideo}
      FROM media m, _home_v_version_projects_locales l, _home_v v
      WHERE p.video_id IS NULL AND p.image_id = m.id AND m.filename = 'rheino-highlight-shop-product-variants.webp'
        AND l._parent_id = p.id AND l.title = 'Forma' AND v.id = p._parent_id AND v.latest;
  `)
  for (const project of projects) {
    // Append to published and draft orders independently. An intentionally empty gallery stays empty.
    await db.execute(sql`
      WITH sample AS (
        SELECT h.id AS home_id, left(md5('portfolio-film-' || h.id || ${project.title}::text), 24) AS uuid FROM home h
      ), copy(locale, category, description) AS (VALUES
        ('de'::_locales, ${project.de.category}::text, ${project.de.description}::text),
        ('en'::_locales, ${project.en.category}::text, ${project.en.description}::text)
      ), published AS (
        INSERT INTO home_projects (_order, _parent_id, id, image_id, video_id)
        SELECT max(p._order) + 1, s.home_id, s.uuid, ${project.image}, ${project.video}
        FROM sample s JOIN home_projects p ON p._parent_id = s.home_id GROUP BY s.home_id, s.uuid
        ON CONFLICT (id) DO NOTHING RETURNING id
      ), translation AS (
        INSERT INTO home_projects_locales (_parent_id, _locale, title, category, description)
        SELECT p.id, c.locale, ${project.title}, c.category, c.description FROM published p CROSS JOIN copy c
      ), draft AS (
        INSERT INTO _home_v_version_projects (_order, _parent_id, _uuid, image_id, video_id)
        SELECT max(p._order) + 1, v.id, s.uuid, ${project.image}, ${project.video}
        FROM _home_v v JOIN _home_v_version_projects p ON p._parent_id = v.id CROSS JOIN sample s
        WHERE v.latest GROUP BY v.id, s.uuid HAVING count(*) FILTER (WHERE p._uuid = s.uuid) = 0 RETURNING id
      )
      INSERT INTO _home_v_version_projects_locales (_parent_id, _locale, title, category, description)
      SELECT p.id, c.locale, ${project.title}, c.category, c.description FROM draft p CROSS JOIN copy c
    `)
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "home_projects" DROP CONSTRAINT "home_projects_video_id_media_id_fk";
  
  ALTER TABLE "_home_v_version_projects" DROP CONSTRAINT "_home_v_version_projects_video_id_media_id_fk";
  
  DROP INDEX "home_projects_video_idx";
  DROP INDEX "_home_v_version_projects_video_idx";
  ALTER TABLE "home_projects" DROP COLUMN "video_id";
  ALTER TABLE "_home_v_version_projects" DROP COLUMN "video_id";`)
}
