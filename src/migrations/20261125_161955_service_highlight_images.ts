import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "services_hero_features" ADD COLUMN "image_id" integer;
  ALTER TABLE "_services_v_version_hero_features" ADD COLUMN "image_id" integer;
  ALTER TABLE "services_hero_features" ADD CONSTRAINT "services_hero_features_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_services_v_version_hero_features" ADD CONSTRAINT "_services_v_version_hero_features_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "services_hero_features_image_idx" ON "services_hero_features" USING btree ("image_id");
  CREATE INDEX "_services_v_version_hero_features_image_idx" ON "_services_v_version_hero_features" USING btree ("image_id");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "services_hero_features" DROP CONSTRAINT "services_hero_features_image_id_media_id_fk";
  
  ALTER TABLE "_services_v_version_hero_features" DROP CONSTRAINT "_services_v_version_hero_features_image_id_media_id_fk";
  
  DROP INDEX "services_hero_features_image_idx";
  DROP INDEX "_services_v_version_hero_features_image_idx";
  ALTER TABLE "services_hero_features" DROP COLUMN "image_id";
  ALTER TABLE "_services_v_version_hero_features" DROP COLUMN "image_id";`)
}
