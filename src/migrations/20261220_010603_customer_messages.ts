import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_customer_messages_locale" AS ENUM('de', 'en');
  CREATE TYPE "public"."enum_customer_messages_status" AS ENUM('draft', 'sent');
  CREATE TABLE "customer_messages" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"customer_id" integer NOT NULL,
  	"locale" "enum_customer_messages_locale" DEFAULT 'de' NOT NULL,
  	"subject" varchar NOT NULL,
  	"body" varchar NOT NULL,
  	"link_url" varchar,
  	"link_label" varchar,
  	"status" "enum_customer_messages_status" DEFAULT 'draft' NOT NULL,
  	"sent_at" timestamp(3) with time zone,
  	"emailed_at" timestamp(3) with time zone,
  	"read_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "customer_messages_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"orders_id" integer,
  	"quote_requests_id" integer
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "customer_messages_id" integer;
  ALTER TABLE "customer_messages" ADD CONSTRAINT "customer_messages_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "customer_messages_rels" ADD CONSTRAINT "customer_messages_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."customer_messages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "customer_messages_rels" ADD CONSTRAINT "customer_messages_rels_orders_fk" FOREIGN KEY ("orders_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "customer_messages_rels" ADD CONSTRAINT "customer_messages_rels_quote_requests_fk" FOREIGN KEY ("quote_requests_id") REFERENCES "public"."quote_requests"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "customer_messages_customer_idx" ON "customer_messages" USING btree ("customer_id");
  CREATE INDEX "customer_messages_status_idx" ON "customer_messages" USING btree ("status");
  CREATE INDEX "customer_messages_read_at_idx" ON "customer_messages" USING btree ("read_at");
  CREATE INDEX "customer_messages_updated_at_idx" ON "customer_messages" USING btree ("updated_at");
  CREATE INDEX "customer_messages_created_at_idx" ON "customer_messages" USING btree ("created_at");
  CREATE INDEX "customer_messages_rels_order_idx" ON "customer_messages_rels" USING btree ("order");
  CREATE INDEX "customer_messages_rels_parent_idx" ON "customer_messages_rels" USING btree ("parent_id");
  CREATE INDEX "customer_messages_rels_path_idx" ON "customer_messages_rels" USING btree ("path");
  CREATE INDEX "customer_messages_rels_orders_id_idx" ON "customer_messages_rels" USING btree ("orders_id");
  CREATE INDEX "customer_messages_rels_quote_requests_id_idx" ON "customer_messages_rels" USING btree ("quote_requests_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_customer_messages_fk" FOREIGN KEY ("customer_messages_id") REFERENCES "public"."customer_messages"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_customer_messages_id_idx" ON "payload_locked_documents_rels" USING btree ("customer_messages_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "customer_messages" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "customer_messages_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "customer_messages" CASCADE;
  DROP TABLE "customer_messages_rels" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_customer_messages_fk";
  
  DROP INDEX "payload_locked_documents_rels_customer_messages_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "customer_messages_id";
  DROP TYPE "public"."enum_customer_messages_locale";
  DROP TYPE "public"."enum_customer_messages_status";`)
}
