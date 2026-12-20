import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_discount_codes_usage" AS ENUM('single', 'unlimited');
  CREATE TABLE "discount_codes" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"code" varchar NOT NULL,
  	"percent" numeric NOT NULL,
  	"max_discount" numeric,
  	"usage" "enum_discount_codes_usage" DEFAULT 'single' NOT NULL,
  	"starts_at" timestamp(3) with time zone NOT NULL,
  	"ends_at" timestamp(3) with time zone NOT NULL,
  	"note" varchar,
  	"active" boolean DEFAULT true,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "orders" ADD COLUMN "snapshot_discount_code" varchar;
  ALTER TABLE "orders" ADD COLUMN "snapshot_discount_percent" numeric;
  ALTER TABLE "orders" ADD COLUMN "snapshot_discount_max_amount" numeric;
  ALTER TABLE "orders" ADD COLUMN "snapshot_discount_amount" numeric;
  ALTER TABLE "orders" ADD COLUMN "discount_code_id" integer;
  ALTER TABLE "_orders_v" ADD COLUMN "version_snapshot_discount_code" varchar;
  ALTER TABLE "_orders_v" ADD COLUMN "version_snapshot_discount_percent" numeric;
  ALTER TABLE "_orders_v" ADD COLUMN "version_snapshot_discount_max_amount" numeric;
  ALTER TABLE "_orders_v" ADD COLUMN "version_snapshot_discount_amount" numeric;
  ALTER TABLE "_orders_v" ADD COLUMN "version_discount_code_id" integer;
  ALTER TABLE "bills" ADD COLUMN "discount_code_id" integer;
  ALTER TABLE "bills" ADD COLUMN "discount_code" varchar;
  ALTER TABLE "bills" ADD COLUMN "discount_percent" numeric;
  ALTER TABLE "bills" ADD COLUMN "discount_max_amount" numeric;
  ALTER TABLE "bills" ADD COLUMN "discount_amount" numeric DEFAULT 0;
  ALTER TABLE "_bills_v" ADD COLUMN "version_discount_code_id" integer;
  ALTER TABLE "_bills_v" ADD COLUMN "version_discount_code" varchar;
  ALTER TABLE "_bills_v" ADD COLUMN "version_discount_percent" numeric;
  ALTER TABLE "_bills_v" ADD COLUMN "version_discount_max_amount" numeric;
  ALTER TABLE "_bills_v" ADD COLUMN "version_discount_amount" numeric DEFAULT 0;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "discount_codes_id" integer;
  CREATE UNIQUE INDEX "discount_codes_code_idx" ON "discount_codes" USING btree ("code");
  CREATE INDEX "discount_codes_updated_at_idx" ON "discount_codes" USING btree ("updated_at");
  CREATE INDEX "discount_codes_created_at_idx" ON "discount_codes" USING btree ("created_at");
  ALTER TABLE "orders" ADD CONSTRAINT "orders_discount_code_id_discount_codes_id_fk" FOREIGN KEY ("discount_code_id") REFERENCES "public"."discount_codes"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_orders_v" ADD CONSTRAINT "_orders_v_version_discount_code_id_discount_codes_id_fk" FOREIGN KEY ("version_discount_code_id") REFERENCES "public"."discount_codes"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "bills" ADD CONSTRAINT "bills_discount_code_id_discount_codes_id_fk" FOREIGN KEY ("discount_code_id") REFERENCES "public"."discount_codes"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_bills_v" ADD CONSTRAINT "_bills_v_version_discount_code_id_discount_codes_id_fk" FOREIGN KEY ("version_discount_code_id") REFERENCES "public"."discount_codes"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_discount_codes_fk" FOREIGN KEY ("discount_codes_id") REFERENCES "public"."discount_codes"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "orders_discount_code_idx" ON "orders" USING btree ("discount_code_id");
  CREATE INDEX "_orders_v_version_version_discount_code_idx" ON "_orders_v" USING btree ("version_discount_code_id");
  CREATE INDEX "bills_discount_code_idx" ON "bills" USING btree ("discount_code_id");
  CREATE INDEX "_bills_v_version_version_discount_code_idx" ON "_bills_v" USING btree ("version_discount_code_id");
  CREATE INDEX "payload_locked_documents_rels_discount_codes_id_idx" ON "payload_locked_documents_rels" USING btree ("discount_codes_id");`)

  // Hand-added: the database refuses a discount above 50 % (or a broken limit), whoever writes.
  await db.execute(sql`
  ALTER TABLE "discount_codes" ADD CONSTRAINT "discount_codes_percent_range" CHECK ("percent" >= 1 AND "percent" <= 50 AND "percent" = trunc("percent"));
  ALTER TABLE "discount_codes" ADD CONSTRAINT "discount_codes_max_discount_positive" CHECK ("max_discount" IS NULL OR ("max_discount" > 0 AND "max_discount" = trunc("max_discount")));
  ALTER TABLE "orders" ADD CONSTRAINT "orders_snapshot_discount_percent_range" CHECK ("snapshot_discount_percent" IS NULL OR ("snapshot_discount_percent" >= 1 AND "snapshot_discount_percent" <= 50));
  ALTER TABLE "bills" ADD CONSTRAINT "bills_discount_percent_range" CHECK ("discount_percent" IS NULL OR ("discount_percent" >= 1 AND "discount_percent" <= 50));`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "discount_codes" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "discount_codes" CASCADE;
  ALTER TABLE "orders" DROP CONSTRAINT "orders_discount_code_id_discount_codes_id_fk";
  
  ALTER TABLE "_orders_v" DROP CONSTRAINT "_orders_v_version_discount_code_id_discount_codes_id_fk";
  
  ALTER TABLE "bills" DROP CONSTRAINT "bills_discount_code_id_discount_codes_id_fk";
  
  ALTER TABLE "_bills_v" DROP CONSTRAINT "_bills_v_version_discount_code_id_discount_codes_id_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_discount_codes_fk";
  
  DROP INDEX "orders_discount_code_idx";
  DROP INDEX "_orders_v_version_version_discount_code_idx";
  DROP INDEX "bills_discount_code_idx";
  DROP INDEX "_bills_v_version_version_discount_code_idx";
  DROP INDEX "payload_locked_documents_rels_discount_codes_id_idx";
  ALTER TABLE "orders" DROP COLUMN "snapshot_discount_code";
  ALTER TABLE "orders" DROP COLUMN "snapshot_discount_percent";
  ALTER TABLE "orders" DROP COLUMN "snapshot_discount_max_amount";
  ALTER TABLE "orders" DROP COLUMN "snapshot_discount_amount";
  ALTER TABLE "orders" DROP COLUMN "discount_code_id";
  ALTER TABLE "_orders_v" DROP COLUMN "version_snapshot_discount_code";
  ALTER TABLE "_orders_v" DROP COLUMN "version_snapshot_discount_percent";
  ALTER TABLE "_orders_v" DROP COLUMN "version_snapshot_discount_max_amount";
  ALTER TABLE "_orders_v" DROP COLUMN "version_snapshot_discount_amount";
  ALTER TABLE "_orders_v" DROP COLUMN "version_discount_code_id";
  ALTER TABLE "bills" DROP COLUMN "discount_code_id";
  ALTER TABLE "bills" DROP COLUMN "discount_code";
  ALTER TABLE "bills" DROP COLUMN "discount_percent";
  ALTER TABLE "bills" DROP COLUMN "discount_max_amount";
  ALTER TABLE "bills" DROP COLUMN "discount_amount";
  ALTER TABLE "_bills_v" DROP COLUMN "version_discount_code_id";
  ALTER TABLE "_bills_v" DROP COLUMN "version_discount_code";
  ALTER TABLE "_bills_v" DROP COLUMN "version_discount_percent";
  ALTER TABLE "_bills_v" DROP COLUMN "version_discount_max_amount";
  ALTER TABLE "_bills_v" DROP COLUMN "version_discount_amount";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "discount_codes_id";
  DROP TYPE "public"."enum_discount_codes_usage";`)
}
