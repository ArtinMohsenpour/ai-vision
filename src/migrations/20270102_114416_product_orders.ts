import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_products_ordering_packages_billing" AS ENUM('monthly', 'once');
  CREATE TYPE "public"."enum_products_ordering_mode" AS ENUM('off', 'order');
  CREATE TYPE "public"."enum__products_v_version_ordering_packages_billing" AS ENUM('monthly', 'once');
  CREATE TYPE "public"."enum__products_v_version_ordering_mode" AS ENUM('off', 'order');
  CREATE TYPE "public"."enum_product_subscriptions_checkout_locale" AS ENUM('de', 'en');
  CREATE TYPE "public"."enum_product_subscriptions_maintenance_billing_plan" AS ENUM('basic', 'plus');
  CREATE TYPE "public"."enum_trial_codes_usage" AS ENUM('single', 'unlimited');
  CREATE TABLE "products_ordering_packages_includes" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"text" varchar
  );
  
  CREATE TABLE "products_ordering_packages" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"billing" "enum_products_ordering_packages_billing" DEFAULT 'monthly',
  	"price" numeric,
  	"days" numeric DEFAULT 7,
  	"highlighted" boolean DEFAULT false,
  	"active" boolean DEFAULT true
  );
  
  CREATE TABLE "products_ordering_packages_locales" (
  	"name" varchar,
  	"description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" varchar NOT NULL
  );
  
  CREATE TABLE "_products_v_version_ordering_packages_includes" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"text" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_products_v_version_ordering_packages" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"billing" "enum__products_v_version_ordering_packages_billing" DEFAULT 'monthly',
  	"price" numeric,
  	"days" numeric DEFAULT 7,
  	"highlighted" boolean DEFAULT false,
  	"active" boolean DEFAULT true,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_products_v_version_ordering_packages_locales" (
  	"name" varchar,
  	"description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "product_subscriptions" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"customer_id" integer NOT NULL,
  	"product_id" integer,
  	"title" varchar NOT NULL,
  	"package_name" varchar NOT NULL,
  	"package_id" varchar,
  	"monthly_net" numeric NOT NULL,
  	"vat_rate" numeric,
  	"trial_months" numeric,
  	"trial_code_id" integer,
  	"needs_setup" boolean DEFAULT false,
  	"ready_at" timestamp(3) with time zone,
  	"reminder_sent_for" timestamp(3) with time zone,
  	"terms_accepted_at" timestamp(3) with time zone,
  	"checkout_locale" "enum_product_subscriptions_checkout_locale" DEFAULT 'de',
  	"maintenance_billing_session_id" varchar,
  	"maintenance_billing_attempt" varchar,
  	"maintenance_billing_subscription_id" varchar,
  	"maintenance_billing_plan" "enum_product_subscriptions_maintenance_billing_plan",
  	"maintenance_billing_monthly_net" numeric,
  	"maintenance_billing_authorized_at" timestamp(3) with time zone,
  	"maintenance_billing_consented_at" timestamp(3) with time zone,
  	"maintenance_billing_status" varchar,
  	"maintenance_billing_renews_at" timestamp(3) with time zone,
  	"maintenance_billing_ends_at" timestamp(3) with time zone,
  	"maintenance_billing_invoice_status" varchar,
  	"maintenance_billing_invoice_url" varchar,
  	"admin_notes" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "trial_codes" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"code" varchar NOT NULL,
  	"months" numeric DEFAULT 3 NOT NULL,
  	"product_id" integer,
  	"usage" "enum_trial_codes_usage" DEFAULT 'single' NOT NULL,
  	"starts_at" timestamp(3) with time zone NOT NULL,
  	"ends_at" timestamp(3) with time zone NOT NULL,
  	"note" varchar,
  	"active" boolean DEFAULT true,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "products" ADD COLUMN "ordering_mode" "enum_products_ordering_mode" DEFAULT 'off';
  ALTER TABLE "products" ADD COLUMN "ordering_trial_months" numeric DEFAULT 0;
  ALTER TABLE "products" ADD COLUMN "ordering_needs_setup" boolean DEFAULT false;
  ALTER TABLE "products_locales" ADD COLUMN "ordering_contact_note" varchar;
  ALTER TABLE "products_locales" ADD COLUMN "ordering_next_steps" varchar;
  ALTER TABLE "_products_v" ADD COLUMN "version_ordering_mode" "enum__products_v_version_ordering_mode" DEFAULT 'off';
  ALTER TABLE "_products_v" ADD COLUMN "version_ordering_trial_months" numeric DEFAULT 0;
  ALTER TABLE "_products_v" ADD COLUMN "version_ordering_needs_setup" boolean DEFAULT false;
  ALTER TABLE "_products_v_locales" ADD COLUMN "version_ordering_contact_note" varchar;
  ALTER TABLE "_products_v_locales" ADD COLUMN "version_ordering_next_steps" varchar;
  ALTER TABLE "orders" ADD COLUMN "snapshot_product_id" numeric;
  ALTER TABLE "_orders_v" ADD COLUMN "version_snapshot_product_id" numeric;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "product_subscriptions_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "trial_codes_id" integer;
  ALTER TABLE "products_ordering_packages_includes" ADD CONSTRAINT "products_ordering_packages_includes_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."products_ordering_packages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "products_ordering_packages" ADD CONSTRAINT "products_ordering_packages_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "products_ordering_packages_locales" ADD CONSTRAINT "products_ordering_packages_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."products_ordering_packages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_products_v_version_ordering_packages_includes" ADD CONSTRAINT "_products_v_version_ordering_packages_includes_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_products_v_version_ordering_packages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_products_v_version_ordering_packages" ADD CONSTRAINT "_products_v_version_ordering_packages_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_products_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_products_v_version_ordering_packages_locales" ADD CONSTRAINT "_products_v_version_ordering_packages_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_products_v_version_ordering_packages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "product_subscriptions" ADD CONSTRAINT "product_subscriptions_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "product_subscriptions" ADD CONSTRAINT "product_subscriptions_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "product_subscriptions" ADD CONSTRAINT "product_subscriptions_trial_code_id_trial_codes_id_fk" FOREIGN KEY ("trial_code_id") REFERENCES "public"."trial_codes"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "trial_codes" ADD CONSTRAINT "trial_codes_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "products_ordering_packages_includes_order_idx" ON "products_ordering_packages_includes" USING btree ("_order");
  CREATE INDEX "products_ordering_packages_includes_parent_id_idx" ON "products_ordering_packages_includes" USING btree ("_parent_id");
  CREATE INDEX "products_ordering_packages_includes_locale_idx" ON "products_ordering_packages_includes" USING btree ("_locale");
  CREATE INDEX "products_ordering_packages_order_idx" ON "products_ordering_packages" USING btree ("_order");
  CREATE INDEX "products_ordering_packages_parent_id_idx" ON "products_ordering_packages" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "products_ordering_packages_locales_locale_parent_id_unique" ON "products_ordering_packages_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "products_ordering_packages_locales_parent_id_idx" ON "products_ordering_packages_locales" USING btree ("_parent_id");
  CREATE INDEX "_products_v_version_ordering_packages_includes_order_idx" ON "_products_v_version_ordering_packages_includes" USING btree ("_order");
  CREATE INDEX "_products_v_version_ordering_packages_includes_parent_id_idx" ON "_products_v_version_ordering_packages_includes" USING btree ("_parent_id");
  CREATE INDEX "_products_v_version_ordering_packages_includes_locale_idx" ON "_products_v_version_ordering_packages_includes" USING btree ("_locale");
  CREATE INDEX "_products_v_version_ordering_packages_order_idx" ON "_products_v_version_ordering_packages" USING btree ("_order");
  CREATE INDEX "_products_v_version_ordering_packages_parent_id_idx" ON "_products_v_version_ordering_packages" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "_products_v_version_ordering_packages_locales_locale_parent_" ON "_products_v_version_ordering_packages_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "_products_v_version_ordering_packages_locales_parent_id_idx" ON "_products_v_version_ordering_packages_locales" USING btree ("_parent_id");
  CREATE INDEX "product_subscriptions_customer_idx" ON "product_subscriptions" USING btree ("customer_id");
  CREATE INDEX "product_subscriptions_product_idx" ON "product_subscriptions" USING btree ("product_id");
  CREATE INDEX "product_subscriptions_trial_code_idx" ON "product_subscriptions" USING btree ("trial_code_id");
  CREATE INDEX "product_subscriptions_maintenance_billing_maintenance_bi_idx" ON "product_subscriptions" USING btree ("maintenance_billing_subscription_id");
  CREATE INDEX "product_subscriptions_updated_at_idx" ON "product_subscriptions" USING btree ("updated_at");
  CREATE INDEX "product_subscriptions_created_at_idx" ON "product_subscriptions" USING btree ("created_at");
  CREATE UNIQUE INDEX "trial_codes_code_idx" ON "trial_codes" USING btree ("code");
  CREATE INDEX "trial_codes_product_idx" ON "trial_codes" USING btree ("product_id");
  CREATE INDEX "trial_codes_updated_at_idx" ON "trial_codes" USING btree ("updated_at");
  CREATE INDEX "trial_codes_created_at_idx" ON "trial_codes" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_product_subscriptions_fk" FOREIGN KEY ("product_subscriptions_id") REFERENCES "public"."product_subscriptions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_trial_codes_fk" FOREIGN KEY ("trial_codes_id") REFERENCES "public"."trial_codes"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_product_subscriptions_id_idx" ON "payload_locked_documents_rels" USING btree ("product_subscriptions_id");
  CREATE INDEX "payload_locked_documents_rels_trial_codes_id_idx" ON "payload_locked_documents_rels" USING btree ("trial_codes_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "products_ordering_packages_includes" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "products_ordering_packages" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "products_ordering_packages_locales" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_products_v_version_ordering_packages_includes" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_products_v_version_ordering_packages" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_products_v_version_ordering_packages_locales" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "product_subscriptions" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "trial_codes" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "products_ordering_packages_includes" CASCADE;
  DROP TABLE "products_ordering_packages" CASCADE;
  DROP TABLE "products_ordering_packages_locales" CASCADE;
  DROP TABLE "_products_v_version_ordering_packages_includes" CASCADE;
  DROP TABLE "_products_v_version_ordering_packages" CASCADE;
  DROP TABLE "_products_v_version_ordering_packages_locales" CASCADE;
  DROP TABLE "product_subscriptions" CASCADE;
  DROP TABLE "trial_codes" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_product_subscriptions_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_trial_codes_fk";
  
  DROP INDEX IF EXISTS "payload_locked_documents_rels_product_subscriptions_id_idx";
  DROP INDEX IF EXISTS "payload_locked_documents_rels_trial_codes_id_idx";
  ALTER TABLE "products" DROP COLUMN "ordering_mode";
  ALTER TABLE "products" DROP COLUMN "ordering_trial_months";
  ALTER TABLE "products" DROP COLUMN "ordering_needs_setup";
  ALTER TABLE "products_locales" DROP COLUMN "ordering_contact_note";
  ALTER TABLE "products_locales" DROP COLUMN "ordering_next_steps";
  ALTER TABLE "_products_v" DROP COLUMN "version_ordering_mode";
  ALTER TABLE "_products_v" DROP COLUMN "version_ordering_trial_months";
  ALTER TABLE "_products_v" DROP COLUMN "version_ordering_needs_setup";
  ALTER TABLE "_products_v_locales" DROP COLUMN "version_ordering_contact_note";
  ALTER TABLE "_products_v_locales" DROP COLUMN "version_ordering_next_steps";
  ALTER TABLE "orders" DROP COLUMN "snapshot_product_id";
  ALTER TABLE "_orders_v" DROP COLUMN "version_snapshot_product_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "product_subscriptions_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "trial_codes_id";
  DROP TYPE "public"."enum_products_ordering_packages_billing";
  DROP TYPE "public"."enum_products_ordering_mode";
  DROP TYPE "public"."enum__products_v_version_ordering_packages_billing";
  DROP TYPE "public"."enum__products_v_version_ordering_mode";
  DROP TYPE "public"."enum_product_subscriptions_checkout_locale";
  DROP TYPE "public"."enum_product_subscriptions_maintenance_billing_plan";
  DROP TYPE "public"."enum_trial_codes_usage";`)
}
