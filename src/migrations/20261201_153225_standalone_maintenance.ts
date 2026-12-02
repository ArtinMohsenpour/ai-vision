import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_maintenance_enrollments_checkout_locale" AS ENUM('de', 'en');
  CREATE TYPE "public"."enum_maintenance_enrollments_source" AS ENUM('assigned', 'self');
  CREATE TABLE "maintenance_plans" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"monthly_net" numeric NOT NULL,
  	"available_online" boolean DEFAULT false,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "maintenance_plans_locales" (
  	"title" varchar NOT NULL,
  	"description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "maintenance_enrollments" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"customer_id" integer NOT NULL,
  	"plan_id" integer,
  	"checkout_locale" "enum_maintenance_enrollments_checkout_locale" DEFAULT 'de',
  	"title" varchar,
  	"description" varchar,
  	"monthly_net" numeric,
  	"vat_rate" numeric,
  	"source" "enum_maintenance_enrollments_source" DEFAULT 'assigned',
  	"maintenance_billing_session_id" varchar,
  	"maintenance_billing_attempt" varchar,
  	"maintenance_billing_subscription_id" varchar,
  	"maintenance_billing_consented_at" timestamp(3) with time zone,
  	"maintenance_billing_status" varchar,
  	"maintenance_billing_renews_at" timestamp(3) with time zone,
  	"maintenance_billing_ends_at" timestamp(3) with time zone,
  	"maintenance_billing_invoice_status" varchar,
  	"maintenance_billing_invoice_url" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "maintenance_plans_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "maintenance_enrollments_id" integer;
  ALTER TABLE "maintenance_plans_locales" ADD CONSTRAINT "maintenance_plans_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."maintenance_plans"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "maintenance_enrollments" ADD CONSTRAINT "maintenance_enrollments_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "maintenance_enrollments" ADD CONSTRAINT "maintenance_enrollments_plan_id_maintenance_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."maintenance_plans"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "maintenance_plans_updated_at_idx" ON "maintenance_plans" USING btree ("updated_at");
  CREATE INDEX "maintenance_plans_created_at_idx" ON "maintenance_plans" USING btree ("created_at");
  CREATE UNIQUE INDEX "maintenance_plans_locales_locale_parent_id_unique" ON "maintenance_plans_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "maintenance_plans_locales_parent_id_idx" ON "maintenance_plans_locales" USING btree ("_parent_id");
  CREATE INDEX "maintenance_enrollments_customer_idx" ON "maintenance_enrollments" USING btree ("customer_id");
  CREATE INDEX "maintenance_enrollments_plan_idx" ON "maintenance_enrollments" USING btree ("plan_id");
  CREATE INDEX "maintenance_enrollments_maintenance_billing_maintenance__idx" ON "maintenance_enrollments" USING btree ("maintenance_billing_subscription_id");
  CREATE INDEX "maintenance_enrollments_updated_at_idx" ON "maintenance_enrollments" USING btree ("updated_at");
  CREATE INDEX "maintenance_enrollments_created_at_idx" ON "maintenance_enrollments" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_maintenance_plans_fk" FOREIGN KEY ("maintenance_plans_id") REFERENCES "public"."maintenance_plans"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_maintenance_enrollments_fk" FOREIGN KEY ("maintenance_enrollments_id") REFERENCES "public"."maintenance_enrollments"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_maintenance_plans_id_idx" ON "payload_locked_documents_rels" USING btree ("maintenance_plans_id");
  CREATE INDEX "payload_locked_documents_rels_maintenance_enrollments_id_idx" ON "payload_locked_documents_rels" USING btree ("maintenance_enrollments_id");`)
  await db.execute(sql`
    WITH basic AS (
      INSERT INTO maintenance_plans (monthly_net, available_online) VALUES (5000, true)
      RETURNING id
    ), plus AS (
      INSERT INTO maintenance_plans (monthly_net, available_online) VALUES (20000, true)
      RETURNING id
    )
    INSERT INTO maintenance_plans_locales ("_parent_id", "_locale", title, description)
    SELECT id, 'en'::_locales, 'Website Maintenance', 'Website updates, security fixes and one small change of up to 30 minutes per month.' FROM basic
    UNION ALL SELECT id, 'de'::_locales, 'Website-Wartung', 'Updates, Sicherheitsupdates und eine kleine Änderung von bis zu 30 Minuten pro Monat.' FROM basic
    UNION ALL SELECT id, 'en'::_locales, 'Website Maintenance Plus', 'Website maintenance with all extras covered and up to two hours of changes per month.' FROM plus
    UNION ALL SELECT id, 'de'::_locales, 'Website-Wartung Plus', 'Website-Wartung mit allen Extras und bis zu zwei Stunden Änderungen pro Monat.' FROM plus;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "payload_locked_documents_rels"
      DROP COLUMN "maintenance_enrollments_id",
      DROP COLUMN "maintenance_plans_id";
    DROP TABLE "maintenance_enrollments";
    DROP TABLE "maintenance_plans_locales";
    DROP TABLE "maintenance_plans";
    DROP TYPE "public"."enum_maintenance_enrollments_checkout_locale";
    DROP TYPE "public"."enum_maintenance_enrollments_source";
  `)
}
