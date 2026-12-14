import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_invoices_kind" AS ENUM('invoice', 'deposit', 'final');
  CREATE TYPE "public"."enum_invoices_payment_method" AS ENUM('stripe', 'bank_transfer', 'other');
  CREATE TYPE "public"."enum_invoices_locale" AS ENUM('de', 'en');
  CREATE TABLE "invoices" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"number" varchar NOT NULL,
  	"kind" "enum_invoices_kind" NOT NULL,
  	"amount" numeric NOT NULL,
  	"issued_at" timestamp(3) with time zone NOT NULL,
  	"paid_at" timestamp(3) with time zone NOT NULL,
  	"payment_method" "enum_invoices_payment_method" NOT NULL,
  	"customer_id" integer NOT NULL,
  	"order_id" integer,
  	"bill_id" integer,
  	"payment_key" varchar NOT NULL,
  	"locale" "enum_invoices_locale" DEFAULT 'de' NOT NULL,
  	"test_mode" boolean DEFAULT false,
  	"data" jsonb NOT NULL,
  	"pdf_file_name" varchar,
  	"pdf_sha256" varchar,
  	"pdf_size" numeric,
  	"pdf_rendered_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "orders_manual_payments" ADD COLUMN "issue_invoice" boolean DEFAULT false;
  ALTER TABLE "orders_manual_payments" ADD COLUMN "invoice_id" integer;
  ALTER TABLE "orders_manual_payments" ADD COLUMN "test_mode" boolean;
  ALTER TABLE "_orders_v_version_manual_payments" ADD COLUMN "issue_invoice" boolean DEFAULT false;
  ALTER TABLE "_orders_v_version_manual_payments" ADD COLUMN "invoice_id" integer;
  ALTER TABLE "_orders_v_version_manual_payments" ADD COLUMN "test_mode" boolean;
  ALTER TABLE "bills_manual_payments" ADD COLUMN "issue_invoice" boolean DEFAULT false;
  ALTER TABLE "bills_manual_payments" ADD COLUMN "invoice_id" integer;
  ALTER TABLE "bills_manual_payments" ADD COLUMN "test_mode" boolean;
  ALTER TABLE "bills" ADD COLUMN "service_period_from" timestamp(3) with time zone;
  ALTER TABLE "bills" ADD COLUMN "service_period_until" timestamp(3) with time zone;
  ALTER TABLE "_bills_v_version_manual_payments" ADD COLUMN "issue_invoice" boolean DEFAULT false;
  ALTER TABLE "_bills_v_version_manual_payments" ADD COLUMN "invoice_id" integer;
  ALTER TABLE "_bills_v_version_manual_payments" ADD COLUMN "test_mode" boolean;
  ALTER TABLE "_bills_v" ADD COLUMN "version_service_period_from" timestamp(3) with time zone;
  ALTER TABLE "_bills_v" ADD COLUMN "version_service_period_until" timestamp(3) with time zone;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "invoices_id" integer;
  ALTER TABLE "shop_settings" ADD COLUMN "invoice_legal_name" varchar;
  ALTER TABLE "shop_settings" ADD COLUMN "invoice_street" varchar;
  ALTER TABLE "shop_settings" ADD COLUMN "invoice_postal_code" varchar;
  ALTER TABLE "shop_settings" ADD COLUMN "invoice_city" varchar;
  ALTER TABLE "shop_settings" ADD COLUMN "invoice_country" varchar DEFAULT 'Deutschland';
  ALTER TABLE "shop_settings" ADD COLUMN "invoice_email" varchar;
  ALTER TABLE "shop_settings" ADD COLUMN "invoice_phone" varchar;
  ALTER TABLE "shop_settings" ADD COLUMN "invoice_website" varchar;
  ALTER TABLE "shop_settings" ADD COLUMN "invoice_tax_number" varchar;
  ALTER TABLE "shop_settings" ADD COLUMN "invoice_vat_id" varchar;
  ALTER TABLE "shop_settings" ADD COLUMN "invoice_small_business" boolean DEFAULT true;
  ALTER TABLE "shop_settings" ADD COLUMN "invoice_bank_name" varchar;
  ALTER TABLE "shop_settings" ADD COLUMN "invoice_iban" varchar;
  ALTER TABLE "shop_settings" ADD COLUMN "invoice_bic" varchar;
  ALTER TABLE "shop_settings" ADD COLUMN "invoice_number_prefix" varchar DEFAULT 'RE';
  ALTER TABLE "shop_settings" ADD COLUMN "invoice_first_number" numeric DEFAULT 1;
  ALTER TABLE "shop_settings" ADD COLUMN "invoice_footer_note" varchar;
  ALTER TABLE "shop_settings" ADD COLUMN "invoice_invoicing_since" timestamp(3) with time zone;
  ALTER TABLE "invoices" ADD CONSTRAINT "invoices_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "invoices" ADD CONSTRAINT "invoices_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "invoices" ADD CONSTRAINT "invoices_bill_id_bills_id_fk" FOREIGN KEY ("bill_id") REFERENCES "public"."bills"("id") ON DELETE set null ON UPDATE no action;
  CREATE UNIQUE INDEX "invoices_number_idx" ON "invoices" USING btree ("number");
  CREATE INDEX "invoices_customer_idx" ON "invoices" USING btree ("customer_id");
  CREATE INDEX "invoices_order_idx" ON "invoices" USING btree ("order_id");
  CREATE INDEX "invoices_bill_idx" ON "invoices" USING btree ("bill_id");
  CREATE UNIQUE INDEX "invoices_payment_key_idx" ON "invoices" USING btree ("payment_key");
  CREATE INDEX "invoices_updated_at_idx" ON "invoices" USING btree ("updated_at");
  CREATE INDEX "invoices_created_at_idx" ON "invoices" USING btree ("created_at");
  ALTER TABLE "orders_manual_payments" ADD CONSTRAINT "orders_manual_payments_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_orders_v_version_manual_payments" ADD CONSTRAINT "_orders_v_version_manual_payments_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "bills_manual_payments" ADD CONSTRAINT "bills_manual_payments_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_bills_v_version_manual_payments" ADD CONSTRAINT "_bills_v_version_manual_payments_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_invoices_fk" FOREIGN KEY ("invoices_id") REFERENCES "public"."invoices"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "orders_manual_payments_invoice_idx" ON "orders_manual_payments" USING btree ("invoice_id");
  CREATE INDEX "_orders_v_version_manual_payments_invoice_idx" ON "_orders_v_version_manual_payments" USING btree ("invoice_id");
  CREATE INDEX "bills_manual_payments_invoice_idx" ON "bills_manual_payments" USING btree ("invoice_id");
  CREATE INDEX "_bills_v_version_manual_payments_invoice_idx" ON "_bills_v_version_manual_payments" USING btree ("invoice_id");
  CREATE INDEX "payload_locked_documents_rels_invoices_id_idx" ON "payload_locked_documents_rels" USING btree ("invoices_id");`)

  // Hand-added: gapless invoice numbers per range (e.g. RE-2026), taken inside the invoice's transaction.
  await db.execute(sql`
  CREATE TABLE "invoice_counters" ("range" varchar PRIMARY KEY NOT NULL, "last" integer NOT NULL);`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`DROP TABLE "invoice_counters";`)
  await db.execute(sql`
   ALTER TABLE "invoices" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "invoices" CASCADE;
  ALTER TABLE "orders_manual_payments" DROP CONSTRAINT "orders_manual_payments_invoice_id_invoices_id_fk";
  
  ALTER TABLE "_orders_v_version_manual_payments" DROP CONSTRAINT "_orders_v_version_manual_payments_invoice_id_invoices_id_fk";
  
  ALTER TABLE "bills_manual_payments" DROP CONSTRAINT "bills_manual_payments_invoice_id_invoices_id_fk";
  
  ALTER TABLE "_bills_v_version_manual_payments" DROP CONSTRAINT "_bills_v_version_manual_payments_invoice_id_invoices_id_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_invoices_fk";
  
  DROP INDEX "orders_manual_payments_invoice_idx";
  DROP INDEX "_orders_v_version_manual_payments_invoice_idx";
  DROP INDEX "bills_manual_payments_invoice_idx";
  DROP INDEX "_bills_v_version_manual_payments_invoice_idx";
  DROP INDEX "payload_locked_documents_rels_invoices_id_idx";
  ALTER TABLE "orders_manual_payments" DROP COLUMN "issue_invoice";
  ALTER TABLE "orders_manual_payments" DROP COLUMN "invoice_id";
  ALTER TABLE "orders_manual_payments" DROP COLUMN "test_mode";
  ALTER TABLE "_orders_v_version_manual_payments" DROP COLUMN "issue_invoice";
  ALTER TABLE "_orders_v_version_manual_payments" DROP COLUMN "invoice_id";
  ALTER TABLE "_orders_v_version_manual_payments" DROP COLUMN "test_mode";
  ALTER TABLE "bills_manual_payments" DROP COLUMN "issue_invoice";
  ALTER TABLE "bills_manual_payments" DROP COLUMN "invoice_id";
  ALTER TABLE "bills_manual_payments" DROP COLUMN "test_mode";
  ALTER TABLE "bills" DROP COLUMN "service_period_from";
  ALTER TABLE "bills" DROP COLUMN "service_period_until";
  ALTER TABLE "_bills_v_version_manual_payments" DROP COLUMN "issue_invoice";
  ALTER TABLE "_bills_v_version_manual_payments" DROP COLUMN "invoice_id";
  ALTER TABLE "_bills_v_version_manual_payments" DROP COLUMN "test_mode";
  ALTER TABLE "_bills_v" DROP COLUMN "version_service_period_from";
  ALTER TABLE "_bills_v" DROP COLUMN "version_service_period_until";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "invoices_id";
  ALTER TABLE "shop_settings" DROP COLUMN "invoice_legal_name";
  ALTER TABLE "shop_settings" DROP COLUMN "invoice_street";
  ALTER TABLE "shop_settings" DROP COLUMN "invoice_postal_code";
  ALTER TABLE "shop_settings" DROP COLUMN "invoice_city";
  ALTER TABLE "shop_settings" DROP COLUMN "invoice_country";
  ALTER TABLE "shop_settings" DROP COLUMN "invoice_email";
  ALTER TABLE "shop_settings" DROP COLUMN "invoice_phone";
  ALTER TABLE "shop_settings" DROP COLUMN "invoice_website";
  ALTER TABLE "shop_settings" DROP COLUMN "invoice_tax_number";
  ALTER TABLE "shop_settings" DROP COLUMN "invoice_vat_id";
  ALTER TABLE "shop_settings" DROP COLUMN "invoice_small_business";
  ALTER TABLE "shop_settings" DROP COLUMN "invoice_bank_name";
  ALTER TABLE "shop_settings" DROP COLUMN "invoice_iban";
  ALTER TABLE "shop_settings" DROP COLUMN "invoice_bic";
  ALTER TABLE "shop_settings" DROP COLUMN "invoice_number_prefix";
  ALTER TABLE "shop_settings" DROP COLUMN "invoice_first_number";
  ALTER TABLE "shop_settings" DROP COLUMN "invoice_footer_note";
  ALTER TABLE "shop_settings" DROP COLUMN "invoice_invoicing_since";
  DROP TYPE "public"."enum_invoices_kind";
  DROP TYPE "public"."enum_invoices_payment_method";
  DROP TYPE "public"."enum_invoices_locale";`)
}
