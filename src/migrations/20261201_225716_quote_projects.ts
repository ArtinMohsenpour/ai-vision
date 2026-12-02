import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    CREATE TYPE "public"."enum_quote_requests_project_status" AS ENUM('quote_only', 'planned', 'in_progress', 'delivered', 'completed', 'cancelled');
    ALTER TABLE "quote_requests" ADD COLUMN "request_label" varchar;
    ALTER TABLE "quote_requests" ADD COLUMN "project_status" "enum_quote_requests_project_status" DEFAULT 'quote_only' NOT NULL;
    ALTER TABLE "quote_requests" ADD COLUMN "project_name" varchar;
    CREATE INDEX "quote_requests_project_status_idx" ON "quote_requests" USING btree ("project_status");

    UPDATE "quote_requests" AS q
    SET "request_label" = concat_ws(' · ', COALESCE(q.number, '#' || q.id::text),
      NULLIF(q.service_title, ''), NULLIF(trim(concat_ws(' ', c.first_name, c.last_name)), ''))
    FROM "customers" AS c WHERE q.customer_id = c.id;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DROP INDEX "quote_requests_project_status_idx";
    ALTER TABLE "quote_requests" DROP COLUMN "request_label";
    ALTER TABLE "quote_requests" DROP COLUMN "project_status";
    ALTER TABLE "quote_requests" DROP COLUMN "project_name";
    DROP TYPE "public"."enum_quote_requests_project_status";
  `)
}
