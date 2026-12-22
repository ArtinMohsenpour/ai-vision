import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "services" ADD COLUMN "show_in_hero" boolean DEFAULT true;
  ALTER TABLE "_services_v" ADD COLUMN "version_show_in_hero" boolean DEFAULT true;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "services" DROP COLUMN "show_in_hero";
  ALTER TABLE "_services_v" DROP COLUMN "version_show_in_hero";`)
}
