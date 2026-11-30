import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "services" ADD COLUMN "ordering_maintenance_price" numeric;
  ALTER TABLE "_services_v" ADD COLUMN "version_ordering_maintenance_price" numeric;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "services" DROP COLUMN "ordering_maintenance_price";
  ALTER TABLE "_services_v" DROP COLUMN "version_ordering_maintenance_price";`)
}
