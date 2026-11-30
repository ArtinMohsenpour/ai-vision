import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_form_submissions_reply_history_method" AS ENUM('email', 'external');
  CREATE TYPE "public"."enum_form_submissions_reply_from" AS ENUM('info@rheino.de', 'sale@rheino.de', 'no-reply@rheino.de');
  CREATE TABLE "form_submissions_reply_history" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"subject" varchar,
  	"from" varchar,
  	"sent_at" timestamp(3) with time zone,
  	"method" "enum_form_submissions_reply_history_method",
  	"body" varchar
  );
  
  ALTER TABLE "form_submissions" RENAME COLUMN "reply" TO "plain_reply";
  ALTER TABLE "form_submissions" ADD COLUMN "reply" jsonb;
  ALTER TABLE "form_submissions" ADD COLUMN "reply_from" "enum_form_submissions_reply_from" DEFAULT 'info@rheino.de';
  ALTER TABLE "form_submissions" ADD COLUMN "reply_subject" varchar;
  ALTER TABLE "form_submissions_reply_history" ADD CONSTRAINT "form_submissions_reply_history_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."form_submissions"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "form_submissions_reply_history_order_idx" ON "form_submissions_reply_history" USING btree ("_order");
  CREATE INDEX "form_submissions_reply_history_parent_id_idx" ON "form_submissions_reply_history" USING btree ("_parent_id");

  INSERT INTO "form_submissions_reply_history" ("_order", "_parent_id", "id", "subject", "sent_at", "method", "body")
  SELECT 1, id, left(md5('existing-contact-reply-' || id::text), 24),
    CASE WHEN locale = 'de' THEN 'Rheino · Ihre Anfrage' ELSE 'Rheino · Your enquiry' END,
    replied_at,
    (CASE WHEN status = 'external' THEN 'external' ELSE 'email' END)::"enum_form_submissions_reply_history_method",
    plain_reply
  FROM "form_submissions"
  WHERE replied_at IS NOT NULL AND nullif(trim(plain_reply), '') IS NOT NULL;

  UPDATE "form_submissions"
  SET "reply" = jsonb_build_object('root', jsonb_build_object(
    'type', 'root', 'version', 1, 'direction', NULL::text, 'format', '', 'indent', 0,
    'children', (
      SELECT jsonb_agg(jsonb_build_object(
        'type', 'paragraph', 'version', 1, 'direction', NULL::text, 'format', '', 'indent', 0,
        'textFormat', 0, 'textStyle', '',
        'children', CASE WHEN line = '' THEN '[]'::jsonb ELSE jsonb_build_array(jsonb_build_object(
          'type', 'text', 'version', 1, 'format', 0, 'detail', 0, 'style', '', 'mode', 'normal', 'text', line
        )) END
      ) ORDER BY ordinal)
      FROM unnest(string_to_array(replace("plain_reply", chr(13), ''), chr(10))) WITH ORDINALITY AS lines(line, ordinal)
    )
  ))
  WHERE replied_at IS NULL AND nullif(trim(plain_reply), '') IS NOT NULL;
  ALTER TABLE "form_submissions" DROP COLUMN "plain_reply";`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "form_submissions" ADD COLUMN "plain_reply" varchar;
  UPDATE "form_submissions" AS submission
  SET "plain_reply" = coalesce((
    SELECT "body" FROM "form_submissions_reply_history"
    WHERE "_parent_id" = submission.id ORDER BY "_order" DESC LIMIT 1
  ), (
    SELECT string_agg(node->>'text', ' ' ORDER BY ordinal)
    FROM jsonb_path_query(submission.reply, 'strict $.** ? (@.type == "text")') WITH ORDINALITY AS nodes(node, ordinal)
  ));
  DROP TABLE "form_submissions_reply_history";
  ALTER TABLE "form_submissions" DROP COLUMN "reply";
  ALTER TABLE "form_submissions" RENAME COLUMN "plain_reply" TO "reply";
  ALTER TABLE "form_submissions" DROP COLUMN "reply_from";
  ALTER TABLE "form_submissions" DROP COLUMN "reply_subject";
  DROP TYPE "public"."enum_form_submissions_reply_history_method";
  DROP TYPE "public"."enum_form_submissions_reply_from";`)
}
