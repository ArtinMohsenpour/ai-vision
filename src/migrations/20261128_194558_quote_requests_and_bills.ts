import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_quote_requests_status" AS ENUM('new', 'in_review', 'answered', 'declined');
  CREATE TYPE "public"."enum_quote_requests_locale" AS ENUM('de', 'en');
  CREATE TYPE "public"."enum_bills_lines_pricing" AS ENUM('hourly', 'fixed');
  CREATE TYPE "public"."enum_bills_manual_payments_method" AS ENUM('bank_transfer', 'other');
  CREATE TYPE "public"."enum_bills_payments_status" AS ENUM('open', 'pending', 'paid', 'failed', 'expired');
  CREATE TYPE "public"."enum_bills_status" AS ENUM('draft', 'sent', 'cancelled');
  CREATE TYPE "public"."enum_bills_payment_status" AS ENUM('unpaid', 'deposit_paid', 'paid', 'refunded', 'partially_refunded');
  CREATE TYPE "public"."enum_bills_vat_mode" AS ENUM('shop', 'reverse_charge');
  CREATE TYPE "public"."enum_bills_locale" AS ENUM('de', 'en');
  CREATE TYPE "public"."enum__bills_v_version_lines_pricing" AS ENUM('hourly', 'fixed');
  CREATE TYPE "public"."enum__bills_v_version_manual_payments_method" AS ENUM('bank_transfer', 'other');
  CREATE TYPE "public"."enum__bills_v_version_payments_status" AS ENUM('open', 'pending', 'paid', 'failed', 'expired');
  CREATE TYPE "public"."enum__bills_v_version_status" AS ENUM('draft', 'sent', 'cancelled');
  CREATE TYPE "public"."enum__bills_v_version_payment_status" AS ENUM('unpaid', 'deposit_paid', 'paid', 'refunded', 'partially_refunded');
  CREATE TYPE "public"."enum__bills_v_version_vat_mode" AS ENUM('shop', 'reverse_charge');
  CREATE TYPE "public"."enum__bills_v_version_locale" AS ENUM('de', 'en');
  CREATE TABLE "quote_requests_answers" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"question_id" varchar,
  	"question" varchar,
  	"answer_id" varchar,
  	"answer" varchar
  );
  
  CREATE TABLE "quote_requests" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"number" varchar,
  	"status" "enum_quote_requests_status" DEFAULT 'new' NOT NULL,
  	"customer_id" integer NOT NULL,
  	"service_id" integer,
  	"service_title" varchar,
  	"service_slug" varchar,
  	"locale" "enum_quote_requests_locale" DEFAULT 'de',
  	"description" varchar NOT NULL,
  	"reply" varchar,
  	"replied_at" timestamp(3) with time zone,
  	"admin_notes" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "bills_lines" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"title" varchar NOT NULL,
  	"description" varchar,
  	"work_date" timestamp(3) with time zone,
  	"pricing" "enum_bills_lines_pricing" DEFAULT 'hourly' NOT NULL,
  	"hours" numeric,
  	"hourly_rate" numeric,
  	"amount" numeric,
  	"line_total" numeric DEFAULT 0
  );
  
  CREATE TABLE "bills_manual_payments" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"amount" numeric,
  	"method" "enum_bills_manual_payments_method" DEFAULT 'bank_transfer' NOT NULL,
  	"date" timestamp(3) with time zone NOT NULL,
  	"note" varchar
  );
  
  CREATE TABLE "bills_payments" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"status" "enum_bills_payments_status" NOT NULL,
  	"amount" numeric NOT NULL,
  	"refunded" numeric DEFAULT 0,
  	"checkout_session_id" varchar,
  	"checkout_url" varchar,
  	"expires_at" timestamp(3) with time zone,
  	"payment_intent_id" varchar,
  	"paid_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "bills" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"number" varchar,
  	"status" "enum_bills_status" DEFAULT 'draft' NOT NULL,
  	"payment_status" "enum_bills_payment_status" DEFAULT 'unpaid',
  	"customer_id" integer NOT NULL,
  	"quote_request_id" integer,
  	"title" varchar NOT NULL,
  	"description" varchar,
  	"vat_mode" "enum_bills_vat_mode" DEFAULT 'shop' NOT NULL,
  	"subtotal" numeric DEFAULT 0,
  	"vat_rate" numeric,
  	"vat" numeric DEFAULT 0,
  	"total" numeric DEFAULT 0,
  	"invoice_number" varchar,
  	"amount_paid" numeric DEFAULT 0,
  	"balance_due" numeric DEFAULT 0,
  	"amount_refunded" numeric DEFAULT 0,
  	"billing_name" varchar,
  	"billing_company" varchar,
  	"billing_line1" varchar,
  	"billing_line2" varchar,
  	"billing_postal_code" varchar,
  	"billing_city" varchar,
  	"billing_country" varchar,
  	"billing_vat_id" varchar,
  	"sent_at" timestamp(3) with time zone,
  	"cancelled_at" timestamp(3) with time zone,
  	"locale" "enum_bills_locale" DEFAULT 'de',
  	"terms_accepted_at" timestamp(3) with time zone,
  	"admin_notes" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "_bills_v_version_lines" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar NOT NULL,
  	"description" varchar,
  	"work_date" timestamp(3) with time zone,
  	"pricing" "enum__bills_v_version_lines_pricing" DEFAULT 'hourly' NOT NULL,
  	"hours" numeric,
  	"hourly_rate" numeric,
  	"amount" numeric,
  	"line_total" numeric DEFAULT 0,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_bills_v_version_manual_payments" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"amount" numeric,
  	"method" "enum__bills_v_version_manual_payments_method" DEFAULT 'bank_transfer' NOT NULL,
  	"date" timestamp(3) with time zone NOT NULL,
  	"note" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_bills_v_version_payments" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"status" "enum__bills_v_version_payments_status" NOT NULL,
  	"amount" numeric NOT NULL,
  	"refunded" numeric DEFAULT 0,
  	"checkout_session_id" varchar,
  	"checkout_url" varchar,
  	"expires_at" timestamp(3) with time zone,
  	"payment_intent_id" varchar,
  	"paid_at" timestamp(3) with time zone,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_bills_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_number" varchar,
  	"version_status" "enum__bills_v_version_status" DEFAULT 'draft' NOT NULL,
  	"version_payment_status" "enum__bills_v_version_payment_status" DEFAULT 'unpaid',
  	"version_customer_id" integer NOT NULL,
  	"version_quote_request_id" integer,
  	"version_title" varchar NOT NULL,
  	"version_description" varchar,
  	"version_vat_mode" "enum__bills_v_version_vat_mode" DEFAULT 'shop' NOT NULL,
  	"version_subtotal" numeric DEFAULT 0,
  	"version_vat_rate" numeric,
  	"version_vat" numeric DEFAULT 0,
  	"version_total" numeric DEFAULT 0,
  	"version_invoice_number" varchar,
  	"version_amount_paid" numeric DEFAULT 0,
  	"version_balance_due" numeric DEFAULT 0,
  	"version_amount_refunded" numeric DEFAULT 0,
  	"version_billing_name" varchar,
  	"version_billing_company" varchar,
  	"version_billing_line1" varchar,
  	"version_billing_line2" varchar,
  	"version_billing_postal_code" varchar,
  	"version_billing_city" varchar,
  	"version_billing_country" varchar,
  	"version_billing_vat_id" varchar,
  	"version_sent_at" timestamp(3) with time zone,
  	"version_cancelled_at" timestamp(3) with time zone,
  	"version_locale" "enum__bills_v_version_locale" DEFAULT 'de',
  	"version_terms_accepted_at" timestamp(3) with time zone,
  	"version_admin_notes" varchar,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "quote_requests_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "bills_id" integer;
  ALTER TABLE "quote_requests_answers" ADD CONSTRAINT "quote_requests_answers_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."quote_requests"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "quote_requests" ADD CONSTRAINT "quote_requests_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "quote_requests" ADD CONSTRAINT "quote_requests_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "bills_lines" ADD CONSTRAINT "bills_lines_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."bills"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "bills_manual_payments" ADD CONSTRAINT "bills_manual_payments_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."bills"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "bills_payments" ADD CONSTRAINT "bills_payments_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."bills"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "bills" ADD CONSTRAINT "bills_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "bills" ADD CONSTRAINT "bills_quote_request_id_quote_requests_id_fk" FOREIGN KEY ("quote_request_id") REFERENCES "public"."quote_requests"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_bills_v_version_lines" ADD CONSTRAINT "_bills_v_version_lines_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_bills_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_bills_v_version_manual_payments" ADD CONSTRAINT "_bills_v_version_manual_payments_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_bills_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_bills_v_version_payments" ADD CONSTRAINT "_bills_v_version_payments_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_bills_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_bills_v" ADD CONSTRAINT "_bills_v_parent_id_bills_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."bills"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_bills_v" ADD CONSTRAINT "_bills_v_version_customer_id_customers_id_fk" FOREIGN KEY ("version_customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_bills_v" ADD CONSTRAINT "_bills_v_version_quote_request_id_quote_requests_id_fk" FOREIGN KEY ("version_quote_request_id") REFERENCES "public"."quote_requests"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "quote_requests_answers_order_idx" ON "quote_requests_answers" USING btree ("_order");
  CREATE INDEX "quote_requests_answers_parent_id_idx" ON "quote_requests_answers" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "quote_requests_number_idx" ON "quote_requests" USING btree ("number");
  CREATE INDEX "quote_requests_customer_idx" ON "quote_requests" USING btree ("customer_id");
  CREATE INDEX "quote_requests_service_idx" ON "quote_requests" USING btree ("service_id");
  CREATE INDEX "quote_requests_updated_at_idx" ON "quote_requests" USING btree ("updated_at");
  CREATE INDEX "quote_requests_created_at_idx" ON "quote_requests" USING btree ("created_at");
  CREATE INDEX "bills_lines_order_idx" ON "bills_lines" USING btree ("_order");
  CREATE INDEX "bills_lines_parent_id_idx" ON "bills_lines" USING btree ("_parent_id");
  CREATE INDEX "bills_manual_payments_order_idx" ON "bills_manual_payments" USING btree ("_order");
  CREATE INDEX "bills_manual_payments_parent_id_idx" ON "bills_manual_payments" USING btree ("_parent_id");
  CREATE INDEX "bills_payments_order_idx" ON "bills_payments" USING btree ("_order");
  CREATE INDEX "bills_payments_parent_id_idx" ON "bills_payments" USING btree ("_parent_id");
  CREATE INDEX "bills_payments_checkout_session_id_idx" ON "bills_payments" USING btree ("checkout_session_id");
  CREATE INDEX "bills_payments_payment_intent_id_idx" ON "bills_payments" USING btree ("payment_intent_id");
  CREATE UNIQUE INDEX "bills_number_idx" ON "bills" USING btree ("number");
  CREATE INDEX "bills_customer_idx" ON "bills" USING btree ("customer_id");
  CREATE INDEX "bills_quote_request_idx" ON "bills" USING btree ("quote_request_id");
  CREATE INDEX "bills_updated_at_idx" ON "bills" USING btree ("updated_at");
  CREATE INDEX "bills_created_at_idx" ON "bills" USING btree ("created_at");
  CREATE INDEX "_bills_v_version_lines_order_idx" ON "_bills_v_version_lines" USING btree ("_order");
  CREATE INDEX "_bills_v_version_lines_parent_id_idx" ON "_bills_v_version_lines" USING btree ("_parent_id");
  CREATE INDEX "_bills_v_version_manual_payments_order_idx" ON "_bills_v_version_manual_payments" USING btree ("_order");
  CREATE INDEX "_bills_v_version_manual_payments_parent_id_idx" ON "_bills_v_version_manual_payments" USING btree ("_parent_id");
  CREATE INDEX "_bills_v_version_payments_order_idx" ON "_bills_v_version_payments" USING btree ("_order");
  CREATE INDEX "_bills_v_version_payments_parent_id_idx" ON "_bills_v_version_payments" USING btree ("_parent_id");
  CREATE INDEX "_bills_v_version_payments_checkout_session_id_idx" ON "_bills_v_version_payments" USING btree ("checkout_session_id");
  CREATE INDEX "_bills_v_version_payments_payment_intent_id_idx" ON "_bills_v_version_payments" USING btree ("payment_intent_id");
  CREATE INDEX "_bills_v_parent_idx" ON "_bills_v" USING btree ("parent_id");
  CREATE INDEX "_bills_v_version_version_number_idx" ON "_bills_v" USING btree ("version_number");
  CREATE INDEX "_bills_v_version_version_customer_idx" ON "_bills_v" USING btree ("version_customer_id");
  CREATE INDEX "_bills_v_version_version_quote_request_idx" ON "_bills_v" USING btree ("version_quote_request_id");
  CREATE INDEX "_bills_v_version_version_updated_at_idx" ON "_bills_v" USING btree ("version_updated_at");
  CREATE INDEX "_bills_v_version_version_created_at_idx" ON "_bills_v" USING btree ("version_created_at");
  CREATE INDEX "_bills_v_created_at_idx" ON "_bills_v" USING btree ("created_at");
  CREATE INDEX "_bills_v_updated_at_idx" ON "_bills_v" USING btree ("updated_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_quote_requests_fk" FOREIGN KEY ("quote_requests_id") REFERENCES "public"."quote_requests"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_bills_fk" FOREIGN KEY ("bills_id") REFERENCES "public"."bills"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_quote_requests_id_idx" ON "payload_locked_documents_rels" USING btree ("quote_requests_id");
  CREATE INDEX "payload_locked_documents_rels_bills_id_idx" ON "payload_locked_documents_rels" USING btree ("bills_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "quote_requests_answers" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "quote_requests" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "bills_lines" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "bills_manual_payments" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "bills_payments" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "bills" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_bills_v_version_lines" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_bills_v_version_manual_payments" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_bills_v_version_payments" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_bills_v" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "quote_requests_answers" CASCADE;
  DROP TABLE "quote_requests" CASCADE;
  DROP TABLE "bills_lines" CASCADE;
  DROP TABLE "bills_manual_payments" CASCADE;
  DROP TABLE "bills_payments" CASCADE;
  DROP TABLE "bills" CASCADE;
  DROP TABLE "_bills_v_version_lines" CASCADE;
  DROP TABLE "_bills_v_version_manual_payments" CASCADE;
  DROP TABLE "_bills_v_version_payments" CASCADE;
  DROP TABLE "_bills_v" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_quote_requests_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_bills_fk";
  
  DROP INDEX "payload_locked_documents_rels_quote_requests_id_idx";
  DROP INDEX "payload_locked_documents_rels_bills_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "quote_requests_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "bills_id";
  DROP TYPE "public"."enum_quote_requests_status";
  DROP TYPE "public"."enum_quote_requests_locale";
  DROP TYPE "public"."enum_bills_lines_pricing";
  DROP TYPE "public"."enum_bills_manual_payments_method";
  DROP TYPE "public"."enum_bills_payments_status";
  DROP TYPE "public"."enum_bills_status";
  DROP TYPE "public"."enum_bills_payment_status";
  DROP TYPE "public"."enum_bills_vat_mode";
  DROP TYPE "public"."enum_bills_locale";
  DROP TYPE "public"."enum__bills_v_version_lines_pricing";
  DROP TYPE "public"."enum__bills_v_version_manual_payments_method";
  DROP TYPE "public"."enum__bills_v_version_payments_status";
  DROP TYPE "public"."enum__bills_v_version_status";
  DROP TYPE "public"."enum__bills_v_version_payment_status";
  DROP TYPE "public"."enum__bills_v_version_vat_mode";
  DROP TYPE "public"."enum__bills_v_version_locale";`)
}
