import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'
import { portfolioSamples } from './data/portfolio-samples'
import { isEmptyWebsite } from './data/empty-website'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "home_projects" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"image_id" integer,
  	"url" varchar
  );
  
  CREATE TABLE "home_projects_locales" (
  	"title" varchar,
  	"category" varchar,
  	"description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" varchar NOT NULL
  );
  
  CREATE TABLE "_home_v_version_projects" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"image_id" integer,
  	"url" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_home_v_version_projects_locales" (
  	"title" varchar,
  	"category" varchar,
  	"description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  ALTER TABLE "home_projects" ADD CONSTRAINT "home_projects_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "home_projects" ADD CONSTRAINT "home_projects_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_projects_locales" ADD CONSTRAINT "home_projects_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home_projects"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_home_v_version_projects" ADD CONSTRAINT "_home_v_version_projects_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_home_v_version_projects" ADD CONSTRAINT "_home_v_version_projects_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_home_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_home_v_version_projects_locales" ADD CONSTRAINT "_home_v_version_projects_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_home_v_version_projects"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "home_projects_order_idx" ON "home_projects" USING btree ("_order");
  CREATE INDEX "home_projects_parent_id_idx" ON "home_projects" USING btree ("_parent_id");
  CREATE INDEX "home_projects_image_idx" ON "home_projects" USING btree ("image_id");
  CREATE UNIQUE INDEX "home_projects_locales_locale_parent_id_unique" ON "home_projects_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "home_projects_locales_parent_id_idx" ON "home_projects_locales" USING btree ("_parent_id");
  CREATE INDEX "_home_v_version_projects_order_idx" ON "_home_v_version_projects" USING btree ("_order");
  CREATE INDEX "_home_v_version_projects_parent_id_idx" ON "_home_v_version_projects" USING btree ("_parent_id");
  CREATE INDEX "_home_v_version_projects_image_idx" ON "_home_v_version_projects" USING btree ("image_id");
  CREATE UNIQUE INDEX "_home_v_version_projects_locales_locale_parent_id_unique" ON "_home_v_version_projects_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "_home_v_version_projects_locales_parent_id_idx" ON "_home_v_version_projects_locales" USING btree ("_parent_id");`)

  if (await isEmptyWebsite(db)) return // a new database: `pnpm content:seed` writes the content
  // Populate the new fields on Home and its current draft without publishing other edits.
  const samples = await portfolioSamples(payload, req)
  for (const [index, sample] of samples.entries()) {
    await db.execute(sql`
      WITH copy(locale, category, description) AS (VALUES
        ('de'::_locales, ${sample.de.category}::text, ${sample.de.description}::text),
        ('en'::_locales, ${sample.en.category}::text, ${sample.en.description}::text)
      ), project AS (
        INSERT INTO home_projects (_order, _parent_id, id, image_id)
        SELECT ${index + 1}, id, left(md5('portfolio-' || id || ${sample.title}::text), 24), ${sample.image}
        FROM home RETURNING id
      ), translation AS (
        INSERT INTO home_projects_locales (_parent_id, _locale, title, category, description)
        SELECT project.id, copy.locale, ${sample.title}, copy.category, copy.description FROM project CROSS JOIN copy
      ), version_project AS (
        INSERT INTO _home_v_version_projects (_order, _parent_id, _uuid, image_id)
        SELECT ${index + 1}, version.id, project.id, ${sample.image} FROM _home_v AS version CROSS JOIN project
        WHERE version.latest IS TRUE RETURNING id
      )
      INSERT INTO _home_v_version_projects_locales (_parent_id, _locale, title, category, description)
      SELECT version_project.id, copy.locale, ${sample.title}, copy.category, copy.description
      FROM version_project CROSS JOIN copy
    `)
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "home_projects" CASCADE;
  DROP TABLE "home_projects_locales" CASCADE;
  DROP TABLE "_home_v_version_projects" CASCADE;
  DROP TABLE "_home_v_version_projects_locales" CASCADE;`)
}
