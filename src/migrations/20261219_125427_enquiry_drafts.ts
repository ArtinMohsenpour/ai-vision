import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_enquiry_drafts_enquiry_collection" AS ENUM('form-submissions', 'quote-requests');
  CREATE TYPE "public"."enum_enquiry_drafts_status" AS ENUM('pending', 'ready', 'failed', 'capped');
  CREATE TYPE "public"."enum_enquiry_drafts_failure" AS ENUM('unreachable', 'model', 'stalled');
  CREATE TYPE "public"."enum_enquiry_drafts_urgency" AS ENUM('normal', 'urgent');
  CREATE TABLE "enquiry_drafts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"enquiry_collection" "enum_enquiry_drafts_enquiry_collection" NOT NULL,
  	"enquiry_id" numeric NOT NULL,
  	"status" "enum_enquiry_drafts_status" NOT NULL,
  	"failure" "enum_enquiry_drafts_failure",
  	"request_id" varchar NOT NULL,
  	"category" varchar,
  	"urgency" "enum_enquiry_drafts_urgency",
  	"summary" varchar,
  	"draft" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "enquiry_drafts_id" integer;
  CREATE INDEX "enquiry_drafts_updated_at_idx" ON "enquiry_drafts" USING btree ("updated_at");
  CREATE INDEX "enquiry_drafts_created_at_idx" ON "enquiry_drafts" USING btree ("created_at");
  CREATE UNIQUE INDEX "enquiryCollection_enquiryId_idx" ON "enquiry_drafts" USING btree ("enquiry_collection","enquiry_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_enquiry_drafts_fk" FOREIGN KEY ("enquiry_drafts_id") REFERENCES "public"."enquiry_drafts"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_enquiry_drafts_id_idx" ON "payload_locked_documents_rels" USING btree ("enquiry_drafts_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "enquiry_drafts" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "enquiry_drafts" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_enquiry_drafts_fk";
  
  DROP INDEX "payload_locked_documents_rels_enquiry_drafts_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "enquiry_drafts_id";
  DROP TYPE "public"."enum_enquiry_drafts_enquiry_collection";
  DROP TYPE "public"."enum_enquiry_drafts_status";
  DROP TYPE "public"."enum_enquiry_drafts_failure";
  DROP TYPE "public"."enum_enquiry_drafts_urgency";`)
}
