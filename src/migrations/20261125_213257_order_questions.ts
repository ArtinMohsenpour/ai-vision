import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_services_ordering_questions_answers_interval" AS ENUM('month', 'year');
  CREATE TYPE "public"."enum__services_v_version_ordering_questions_answers_interval" AS ENUM('month', 'year');
  CREATE TYPE "public"."enum_orders_snapshot_answers_recurring_interval" AS ENUM('month', 'year');
  CREATE TYPE "public"."enum__orders_v_version_snapshot_answers_recurring_interval" AS ENUM('month', 'year');
  CREATE TABLE "services_ordering_questions_answers" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"price" numeric,
  	"days" numeric DEFAULT 0,
  	"recurring_price" numeric,
  	"interval" "enum_services_ordering_questions_answers_interval" DEFAULT 'month'
  );
  
  CREATE TABLE "services_ordering_questions_answers_locales" (
  	"label" varchar,
  	"description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" varchar NOT NULL
  );
  
  CREATE TABLE "services_ordering_questions" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"active" boolean DEFAULT true
  );
  
  CREATE TABLE "services_ordering_questions_locales" (
  	"question" varchar,
  	"help" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" varchar NOT NULL
  );
  
  CREATE TABLE "_services_v_version_ordering_questions_answers" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"price" numeric,
  	"days" numeric DEFAULT 0,
  	"recurring_price" numeric,
  	"interval" "enum__services_v_version_ordering_questions_answers_interval" DEFAULT 'month',
  	"_uuid" varchar
  );
  
  CREATE TABLE "_services_v_version_ordering_questions_answers_locales" (
  	"label" varchar,
  	"description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "_services_v_version_ordering_questions" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"active" boolean DEFAULT true,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_services_v_version_ordering_questions_locales" (
  	"question" varchar,
  	"help" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "orders_snapshot_answers" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"question_id" varchar,
  	"question" varchar,
  	"answer_id" varchar,
  	"answer" varchar,
  	"price" numeric,
  	"days" numeric,
  	"recurring_price" numeric,
  	"recurring_interval" "enum_orders_snapshot_answers_recurring_interval"
  );
  
  CREATE TABLE "_orders_v_version_snapshot_answers" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"question_id" varchar,
  	"question" varchar,
  	"answer_id" varchar,
  	"answer" varchar,
  	"price" numeric,
  	"days" numeric,
  	"recurring_price" numeric,
  	"recurring_interval" "enum__orders_v_version_snapshot_answers_recurring_interval",
  	"_uuid" varchar
  );
  
  ALTER TABLE "services_ordering_questions_answers" ADD CONSTRAINT "services_ordering_questions_answers_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."services_ordering_questions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "services_ordering_questions_answers_locales" ADD CONSTRAINT "services_ordering_questions_answers_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."services_ordering_questions_answers"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "services_ordering_questions" ADD CONSTRAINT "services_ordering_questions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."services"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "services_ordering_questions_locales" ADD CONSTRAINT "services_ordering_questions_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."services_ordering_questions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_services_v_version_ordering_questions_answers" ADD CONSTRAINT "_services_v_version_ordering_questions_answers_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_services_v_version_ordering_questions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_services_v_version_ordering_questions_answers_locales" ADD CONSTRAINT "_services_v_version_ordering_questions_answers_locales_pa_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_services_v_version_ordering_questions_answers"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_services_v_version_ordering_questions" ADD CONSTRAINT "_services_v_version_ordering_questions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_services_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_services_v_version_ordering_questions_locales" ADD CONSTRAINT "_services_v_version_ordering_questions_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_services_v_version_ordering_questions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "orders_snapshot_answers" ADD CONSTRAINT "orders_snapshot_answers_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_orders_v_version_snapshot_answers" ADD CONSTRAINT "_orders_v_version_snapshot_answers_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_orders_v"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "services_ordering_questions_answers_order_idx" ON "services_ordering_questions_answers" USING btree ("_order");
  CREATE INDEX "services_ordering_questions_answers_parent_id_idx" ON "services_ordering_questions_answers" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "services_ordering_questions_answers_locales_locale_parent_id" ON "services_ordering_questions_answers_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "services_ordering_questions_answers_locales_parent_id_idx" ON "services_ordering_questions_answers_locales" USING btree ("_parent_id");
  CREATE INDEX "services_ordering_questions_order_idx" ON "services_ordering_questions" USING btree ("_order");
  CREATE INDEX "services_ordering_questions_parent_id_idx" ON "services_ordering_questions" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "services_ordering_questions_locales_locale_parent_id_unique" ON "services_ordering_questions_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "services_ordering_questions_locales_parent_id_idx" ON "services_ordering_questions_locales" USING btree ("_parent_id");
  CREATE INDEX "_services_v_version_ordering_questions_answers_order_idx" ON "_services_v_version_ordering_questions_answers" USING btree ("_order");
  CREATE INDEX "_services_v_version_ordering_questions_answers_parent_id_idx" ON "_services_v_version_ordering_questions_answers" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "_services_v_version_ordering_questions_answers_locales_local" ON "_services_v_version_ordering_questions_answers_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "_services_v_version_ordering_questions_answers_locales_p_idx" ON "_services_v_version_ordering_questions_answers_locales" USING btree ("_parent_id");
  CREATE INDEX "_services_v_version_ordering_questions_order_idx" ON "_services_v_version_ordering_questions" USING btree ("_order");
  CREATE INDEX "_services_v_version_ordering_questions_parent_id_idx" ON "_services_v_version_ordering_questions" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "_services_v_version_ordering_questions_locales_locale_parent" ON "_services_v_version_ordering_questions_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "_services_v_version_ordering_questions_locales_parent_id_idx" ON "_services_v_version_ordering_questions_locales" USING btree ("_parent_id");
  CREATE INDEX "orders_snapshot_answers_order_idx" ON "orders_snapshot_answers" USING btree ("_order");
  CREATE INDEX "orders_snapshot_answers_parent_id_idx" ON "orders_snapshot_answers" USING btree ("_parent_id");
  CREATE INDEX "_orders_v_version_snapshot_answers_order_idx" ON "_orders_v_version_snapshot_answers" USING btree ("_order");
  CREATE INDEX "_orders_v_version_snapshot_answers_parent_id_idx" ON "_orders_v_version_snapshot_answers" USING btree ("_parent_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "services_ordering_questions_answers" CASCADE;
  DROP TABLE "services_ordering_questions_answers_locales" CASCADE;
  DROP TABLE "services_ordering_questions" CASCADE;
  DROP TABLE "services_ordering_questions_locales" CASCADE;
  DROP TABLE "_services_v_version_ordering_questions_answers" CASCADE;
  DROP TABLE "_services_v_version_ordering_questions_answers_locales" CASCADE;
  DROP TABLE "_services_v_version_ordering_questions" CASCADE;
  DROP TABLE "_services_v_version_ordering_questions_locales" CASCADE;
  DROP TABLE "orders_snapshot_answers" CASCADE;
  DROP TABLE "_orders_v_version_snapshot_answers" CASCADE;
  DROP TYPE "public"."enum_services_ordering_questions_answers_interval";
  DROP TYPE "public"."enum__services_v_version_ordering_questions_answers_interval";
  DROP TYPE "public"."enum_orders_snapshot_answers_recurring_interval";
  DROP TYPE "public"."enum__orders_v_version_snapshot_answers_recurring_interval";`)
}
