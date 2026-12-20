import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_orders_maintenance_billing_plan" AS ENUM('basic', 'plus');
  CREATE TYPE "public"."enum__orders_v_version_maintenance_billing_plan" AS ENUM('basic', 'plus');
  CREATE TYPE "public"."enum_maintenance_enrollments_maintenance_billing_plan" AS ENUM('basic', 'plus');
  ALTER TABLE "orders" ADD COLUMN "snapshot_maintenance_basic_offer" numeric;
  ALTER TABLE "orders" ADD COLUMN "snapshot_maintenance_plus_offer" numeric;
  ALTER TABLE "orders" ADD COLUMN "maintenance_billing_plan" "enum_orders_maintenance_billing_plan";
  ALTER TABLE "orders" ADD COLUMN "maintenance_billing_monthly_net" numeric;
  ALTER TABLE "orders" ADD COLUMN "maintenance_billing_authorized_at" timestamp(3) with time zone;
  ALTER TABLE "_orders_v" ADD COLUMN "version_snapshot_maintenance_basic_offer" numeric;
  ALTER TABLE "_orders_v" ADD COLUMN "version_snapshot_maintenance_plus_offer" numeric;
  ALTER TABLE "_orders_v" ADD COLUMN "version_maintenance_billing_plan" "enum__orders_v_version_maintenance_billing_plan";
  ALTER TABLE "_orders_v" ADD COLUMN "version_maintenance_billing_monthly_net" numeric;
  ALTER TABLE "_orders_v" ADD COLUMN "version_maintenance_billing_authorized_at" timestamp(3) with time zone;
  ALTER TABLE "maintenance_enrollments" ADD COLUMN "maintenance_billing_plan" "enum_maintenance_enrollments_maintenance_billing_plan";
  ALTER TABLE "maintenance_enrollments" ADD COLUMN "maintenance_billing_monthly_net" numeric;
  ALTER TABLE "maintenance_enrollments" ADD COLUMN "maintenance_billing_authorized_at" timestamp(3) with time zone;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "orders" DROP COLUMN "snapshot_maintenance_basic_offer";
  ALTER TABLE "orders" DROP COLUMN "snapshot_maintenance_plus_offer";
  ALTER TABLE "orders" DROP COLUMN "maintenance_billing_plan";
  ALTER TABLE "orders" DROP COLUMN "maintenance_billing_monthly_net";
  ALTER TABLE "orders" DROP COLUMN "maintenance_billing_authorized_at";
  ALTER TABLE "_orders_v" DROP COLUMN "version_snapshot_maintenance_basic_offer";
  ALTER TABLE "_orders_v" DROP COLUMN "version_snapshot_maintenance_plus_offer";
  ALTER TABLE "_orders_v" DROP COLUMN "version_maintenance_billing_plan";
  ALTER TABLE "_orders_v" DROP COLUMN "version_maintenance_billing_monthly_net";
  ALTER TABLE "_orders_v" DROP COLUMN "version_maintenance_billing_authorized_at";
  ALTER TABLE "maintenance_enrollments" DROP COLUMN "maintenance_billing_plan";
  ALTER TABLE "maintenance_enrollments" DROP COLUMN "maintenance_billing_monthly_net";
  ALTER TABLE "maintenance_enrollments" DROP COLUMN "maintenance_billing_authorized_at";
  DROP TYPE "public"."enum_orders_maintenance_billing_plan";
  DROP TYPE "public"."enum__orders_v_version_maintenance_billing_plan";
  DROP TYPE "public"."enum_maintenance_enrollments_maintenance_billing_plan";`)
}
