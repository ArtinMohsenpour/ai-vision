import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_security_events_event" AS ENUM('admin-login', 'admin-login-failed', 'admin-locked', 'admin-codes-paused', 'admin-factor-on', 'admin-factor-removed', 'admin-created', 'admin-deleted', 'admin-password-changed', 'customer-login-failed', 'many-failed-logins', 'customer-password-changed', 'customer-factor-on', 'customer-factor-off', 'customer-suspended', 'invoice-downloaded', 'many-downloads', 'webhook-rejected', 'webhook-failed', 'ai-budget-reached', 'signup-limit-reached');
  CREATE TABLE "security_events" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"event" "enum_security_events_event" NOT NULL,
  	"account" varchar,
  	"detail" varchar,
  	"visitor" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "site_switches" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"ai_chat" boolean DEFAULT true,
  	"ai_drafts" boolean DEFAULT true,
  	"sign_up" boolean DEFAULT true,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "security_events_id" integer;
  CREATE INDEX "security_events_event_idx" ON "security_events" USING btree ("event");
  CREATE INDEX "security_events_account_idx" ON "security_events" USING btree ("account");
  CREATE INDEX "security_events_updated_at_idx" ON "security_events" USING btree ("updated_at");
  CREATE INDEX "security_events_created_at_idx" ON "security_events" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_security_events_fk" FOREIGN KEY ("security_events_id") REFERENCES "public"."security_events"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_security_events_id_idx" ON "payload_locked_documents_rels" USING btree ("security_events_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "security_events" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "site_switches" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "security_events" CASCADE;
  DROP TABLE "site_switches" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_security_events_fk";
  
  DROP INDEX "payload_locked_documents_rels_security_events_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "security_events_id";
  DROP TYPE "public"."enum_security_events_event";`)
}
