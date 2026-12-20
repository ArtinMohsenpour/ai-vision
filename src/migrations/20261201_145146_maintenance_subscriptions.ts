import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "orders" ADD COLUMN "maintenance_billing_session_id" varchar;
  ALTER TABLE "orders" ADD COLUMN "maintenance_billing_attempt" varchar;
  ALTER TABLE "orders" ADD COLUMN "maintenance_billing_subscription_id" varchar;
  ALTER TABLE "orders" ADD COLUMN "maintenance_billing_consented_at" timestamp(3) with time zone;
  ALTER TABLE "orders" ADD COLUMN "maintenance_billing_status" varchar;
  ALTER TABLE "orders" ADD COLUMN "maintenance_billing_renews_at" timestamp(3) with time zone;
  ALTER TABLE "orders" ADD COLUMN "maintenance_billing_ends_at" timestamp(3) with time zone;
  ALTER TABLE "orders" ADD COLUMN "maintenance_billing_invoice_status" varchar;
  ALTER TABLE "orders" ADD COLUMN "maintenance_billing_invoice_url" varchar;
  ALTER TABLE "_orders_v" ADD COLUMN "version_maintenance_billing_session_id" varchar;
  ALTER TABLE "_orders_v" ADD COLUMN "version_maintenance_billing_attempt" varchar;
  ALTER TABLE "_orders_v" ADD COLUMN "version_maintenance_billing_subscription_id" varchar;
  ALTER TABLE "_orders_v" ADD COLUMN "version_maintenance_billing_consented_at" timestamp(3) with time zone;
  ALTER TABLE "_orders_v" ADD COLUMN "version_maintenance_billing_status" varchar;
  ALTER TABLE "_orders_v" ADD COLUMN "version_maintenance_billing_renews_at" timestamp(3) with time zone;
  ALTER TABLE "_orders_v" ADD COLUMN "version_maintenance_billing_ends_at" timestamp(3) with time zone;
  ALTER TABLE "_orders_v" ADD COLUMN "version_maintenance_billing_invoice_status" varchar;
  ALTER TABLE "_orders_v" ADD COLUMN "version_maintenance_billing_invoice_url" varchar;
  CREATE INDEX "orders_maintenance_billing_maintenance_billing_subscript_idx" ON "orders" USING btree ("maintenance_billing_subscription_id");
  CREATE INDEX "_orders_v_version_maintenance_billing_version_maintenanc_idx" ON "_orders_v" USING btree ("version_maintenance_billing_subscription_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "orders_maintenance_billing_maintenance_billing_subscript_idx";
  DROP INDEX "_orders_v_version_maintenance_billing_version_maintenanc_idx";
  ALTER TABLE "orders" DROP COLUMN "maintenance_billing_session_id";
  ALTER TABLE "orders" DROP COLUMN "maintenance_billing_attempt";
  ALTER TABLE "orders" DROP COLUMN "maintenance_billing_subscription_id";
  ALTER TABLE "orders" DROP COLUMN "maintenance_billing_consented_at";
  ALTER TABLE "orders" DROP COLUMN "maintenance_billing_status";
  ALTER TABLE "orders" DROP COLUMN "maintenance_billing_renews_at";
  ALTER TABLE "orders" DROP COLUMN "maintenance_billing_ends_at";
  ALTER TABLE "orders" DROP COLUMN "maintenance_billing_invoice_status";
  ALTER TABLE "orders" DROP COLUMN "maintenance_billing_invoice_url";
  ALTER TABLE "_orders_v" DROP COLUMN "version_maintenance_billing_session_id";
  ALTER TABLE "_orders_v" DROP COLUMN "version_maintenance_billing_attempt";
  ALTER TABLE "_orders_v" DROP COLUMN "version_maintenance_billing_subscription_id";
  ALTER TABLE "_orders_v" DROP COLUMN "version_maintenance_billing_consented_at";
  ALTER TABLE "_orders_v" DROP COLUMN "version_maintenance_billing_status";
  ALTER TABLE "_orders_v" DROP COLUMN "version_maintenance_billing_renews_at";
  ALTER TABLE "_orders_v" DROP COLUMN "version_maintenance_billing_ends_at";
  ALTER TABLE "_orders_v" DROP COLUMN "version_maintenance_billing_invoice_status";
  ALTER TABLE "_orders_v" DROP COLUMN "version_maintenance_billing_invoice_url";`)
}
