import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "home_projects_features" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL
  );
  
  CREATE TABLE "home_projects_features_locales" (
  	"text" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" varchar NOT NULL
  );
  
  CREATE TABLE "_home_v_version_projects_features" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_home_v_version_projects_features_locales" (
  	"text" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  ALTER TABLE "home_projects" ADD COLUMN "stack" varchar;
  ALTER TABLE "home_projects_locales" ADD COLUMN "status" varchar;
  ALTER TABLE "home_projects_locales" ADD COLUMN "role" varchar;
  ALTER TABLE "_home_v_version_projects" ADD COLUMN "stack" varchar;
  ALTER TABLE "_home_v_version_projects_locales" ADD COLUMN "status" varchar;
  ALTER TABLE "_home_v_version_projects_locales" ADD COLUMN "role" varchar;
  ALTER TABLE "home_projects_features" ADD CONSTRAINT "home_projects_features_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home_projects"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_projects_features_locales" ADD CONSTRAINT "home_projects_features_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home_projects_features"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_home_v_version_projects_features" ADD CONSTRAINT "_home_v_version_projects_features_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_home_v_version_projects"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_home_v_version_projects_features_locales" ADD CONSTRAINT "_home_v_version_projects_features_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_home_v_version_projects_features"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "home_projects_features_order_idx" ON "home_projects_features" USING btree ("_order");
  CREATE INDEX "home_projects_features_parent_id_idx" ON "home_projects_features" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "home_projects_features_locales_locale_parent_id_unique" ON "home_projects_features_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "home_projects_features_locales_parent_id_idx" ON "home_projects_features_locales" USING btree ("_parent_id");
  CREATE INDEX "_home_v_version_projects_features_order_idx" ON "_home_v_version_projects_features" USING btree ("_order");
  CREATE INDEX "_home_v_version_projects_features_parent_id_idx" ON "_home_v_version_projects_features" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "_home_v_version_projects_features_locales_locale_parent_id_u" ON "_home_v_version_projects_features_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "_home_v_version_projects_features_locales_parent_id_idx" ON "_home_v_version_projects_features_locales" USING btree ("_parent_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "home_projects_features" CASCADE;
  DROP TABLE "home_projects_features_locales" CASCADE;
  DROP TABLE "_home_v_version_projects_features" CASCADE;
  DROP TABLE "_home_v_version_projects_features_locales" CASCADE;
  ALTER TABLE "home_projects" DROP COLUMN "stack";
  ALTER TABLE "home_projects_locales" DROP COLUMN "status";
  ALTER TABLE "home_projects_locales" DROP COLUMN "role";
  ALTER TABLE "_home_v_version_projects" DROP COLUMN "stack";
  ALTER TABLE "_home_v_version_projects_locales" DROP COLUMN "status";
  ALTER TABLE "_home_v_version_projects_locales" DROP COLUMN "role";`)
}
