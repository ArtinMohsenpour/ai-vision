import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_orders_snapshot_maintenance_plan" AS ENUM('none', 'basic', 'plus');
  CREATE TYPE "public"."enum__orders_v_version_snapshot_maintenance_plan" AS ENUM('none', 'basic', 'plus');
  ALTER TABLE "services_ordering_extras" ADD COLUMN "maintenance_surcharge" numeric;
  ALTER TABLE "services" ADD COLUMN "ordering_maintenance_plus_price" numeric;
  ALTER TABLE "services" ADD COLUMN "ordering_maintenance_plus_hours" numeric;
  ALTER TABLE "_services_v_version_ordering_extras" ADD COLUMN "maintenance_surcharge" numeric;
  ALTER TABLE "_services_v" ADD COLUMN "version_ordering_maintenance_plus_price" numeric;
  ALTER TABLE "_services_v" ADD COLUMN "version_ordering_maintenance_plus_hours" numeric;
  ALTER TABLE "orders" ADD COLUMN "snapshot_maintenance_plan" "enum_orders_snapshot_maintenance_plan";
  ALTER TABLE "orders" ADD COLUMN "snapshot_maintenance_monthly" numeric;
  ALTER TABLE "orders" ADD COLUMN "snapshot_maintenance_plus_hours" numeric;
  ALTER TABLE "_orders_v" ADD COLUMN "version_snapshot_maintenance_plan" "enum__orders_v_version_snapshot_maintenance_plan";
  ALTER TABLE "_orders_v" ADD COLUMN "version_snapshot_maintenance_monthly" numeric;
  ALTER TABLE "_orders_v" ADD COLUMN "version_snapshot_maintenance_plus_hours" numeric;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "services_ordering_extras" DROP COLUMN "maintenance_surcharge";
  ALTER TABLE "services" DROP COLUMN "ordering_maintenance_plus_price";
  ALTER TABLE "services" DROP COLUMN "ordering_maintenance_plus_hours";
  ALTER TABLE "_services_v_version_ordering_extras" DROP COLUMN "maintenance_surcharge";
  ALTER TABLE "_services_v" DROP COLUMN "version_ordering_maintenance_plus_price";
  ALTER TABLE "_services_v" DROP COLUMN "version_ordering_maintenance_plus_hours";
  ALTER TABLE "orders" DROP COLUMN "snapshot_maintenance_plan";
  ALTER TABLE "orders" DROP COLUMN "snapshot_maintenance_monthly";
  ALTER TABLE "orders" DROP COLUMN "snapshot_maintenance_plus_hours";
  ALTER TABLE "_orders_v" DROP COLUMN "version_snapshot_maintenance_plan";
  ALTER TABLE "_orders_v" DROP COLUMN "version_snapshot_maintenance_monthly";
  ALTER TABLE "_orders_v" DROP COLUMN "version_snapshot_maintenance_plus_hours";
  DROP TYPE "public"."enum_orders_snapshot_maintenance_plan";
  DROP TYPE "public"."enum__orders_v_version_snapshot_maintenance_plan";`)
}
