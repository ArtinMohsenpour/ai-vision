import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "orders" ADD COLUMN "project_label" varchar;
    ALTER TABLE "_orders_v" ADD COLUMN "version_project_label" varchar;

    UPDATE "orders" AS o
    SET "project_label" = concat_ws(' · ', COALESCE(o.number, '#' || o.id::text),
      NULLIF(o.snapshot_service_title, ''), NULLIF(trim(concat_ws(' ', c.first_name, c.last_name)), ''))
    FROM "customers" AS c WHERE o.customer_id = c.id;

    UPDATE "_orders_v" AS v
    SET "version_project_label" = concat_ws(' · ', COALESCE(v.version_number, '#' || v.parent_id::text),
      NULLIF(v.version_snapshot_service_title, ''), NULLIF(trim(concat_ws(' ', c.first_name, c.last_name)), ''))
    FROM "customers" AS c WHERE v.version_customer_id = c.id;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "orders" DROP COLUMN "project_label";
    ALTER TABLE "_orders_v" DROP COLUMN "version_project_label";
  `)
}
