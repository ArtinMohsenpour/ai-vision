import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_maintenance_enrollments_offer_status" AS ENUM('draft', 'sent', 'withdrawn');
  ALTER TABLE "maintenance_enrollments" ADD COLUMN "quote_request_id" integer;
  ALTER TABLE "maintenance_enrollments" ADD COLUMN "offer_status" "enum_maintenance_enrollments_offer_status" DEFAULT 'sent' NOT NULL;
  ALTER TABLE "maintenance_enrollments" ADD COLUMN "sent_at" timestamp(3) with time zone;
  ALTER TABLE "maintenance_enrollments" ADD COLUMN "replaces_subscription_id" integer;
  ALTER TABLE "maintenance_enrollments" ADD COLUMN "replaces_project_id" integer;
  ALTER TABLE "maintenance_enrollments" ADD CONSTRAINT "maintenance_enrollments_quote_request_id_quote_requests_id_fk" FOREIGN KEY ("quote_request_id") REFERENCES "public"."quote_requests"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "maintenance_enrollments" ADD CONSTRAINT "maintenance_enrollments_replaces_subscription_id_maintenance_enrollments_id_fk" FOREIGN KEY ("replaces_subscription_id") REFERENCES "public"."maintenance_enrollments"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "maintenance_enrollments" ADD CONSTRAINT "maintenance_enrollments_replaces_project_id_orders_id_fk" FOREIGN KEY ("replaces_project_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "maintenance_enrollments_quote_request_idx" ON "maintenance_enrollments" USING btree ("quote_request_id");
  CREATE INDEX "maintenance_enrollments_replaces_subscription_idx" ON "maintenance_enrollments" USING btree ("replaces_subscription_id");
  CREATE INDEX "maintenance_enrollments_replaces_project_idx" ON "maintenance_enrollments" USING btree ("replaces_project_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "maintenance_enrollments" DROP CONSTRAINT "maintenance_enrollments_quote_request_id_quote_requests_id_fk";
  
  ALTER TABLE "maintenance_enrollments" DROP CONSTRAINT "maintenance_enrollments_replaces_subscription_id_maintenance_enrollments_id_fk";
  
  ALTER TABLE "maintenance_enrollments" DROP CONSTRAINT "maintenance_enrollments_replaces_project_id_orders_id_fk";
  
  DROP INDEX "maintenance_enrollments_quote_request_idx";
  DROP INDEX "maintenance_enrollments_replaces_subscription_idx";
  DROP INDEX "maintenance_enrollments_replaces_project_idx";
  ALTER TABLE "maintenance_enrollments" DROP COLUMN "quote_request_id";
  ALTER TABLE "maintenance_enrollments" DROP COLUMN "offer_status";
  ALTER TABLE "maintenance_enrollments" DROP COLUMN "sent_at";
  ALTER TABLE "maintenance_enrollments" DROP COLUMN "replaces_subscription_id";
  ALTER TABLE "maintenance_enrollments" DROP COLUMN "replaces_project_id";
  DROP TYPE "public"."enum_maintenance_enrollments_offer_status";`)
}
