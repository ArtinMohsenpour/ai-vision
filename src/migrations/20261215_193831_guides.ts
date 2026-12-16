import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_guides_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__guides_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__guides_v_published_locale" AS ENUM('de', 'en');
  CREATE TYPE "public"."enum_guides_overview_actions_appearance" AS ENUM('primary', 'secondary');
  CREATE TYPE "public"."enum_guides_overview_actions_link_type" AS ENUM('internal', 'external');
  CREATE TYPE "public"."enum_guides_overview_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  CREATE TYPE "public"."enum_guides_overview_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__guides_overview_v_version_actions_appearance" AS ENUM('primary', 'secondary');
  CREATE TYPE "public"."enum__guides_overview_v_version_actions_link_type" AS ENUM('internal', 'external');
  CREATE TYPE "public"."enum__guides_overview_v_version_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  CREATE TYPE "public"."enum__guides_overview_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__guides_overview_v_published_locale" AS ENUM('de', 'en');
  ALTER TYPE "public"."enum_home_actions_link_page" ADD VALUE 'guides-overview' BEFORE 'contact';
  ALTER TYPE "public"."enum__home_v_version_actions_link_page" ADD VALUE 'guides-overview' BEFORE 'contact';
  ALTER TYPE "public"."enum_services_overview_actions_link_page" ADD VALUE 'guides-overview' BEFORE 'contact';
  ALTER TYPE "public"."enum__services_overview_v_version_actions_link_page" ADD VALUE 'guides-overview' BEFORE 'contact';
  ALTER TYPE "public"."enum_pricing_actions_link_page" ADD VALUE 'guides-overview' BEFORE 'contact';
  ALTER TYPE "public"."enum__pricing_v_version_actions_link_page" ADD VALUE 'guides-overview' BEFORE 'contact';
  ALTER TYPE "public"."enum_about_actions_link_page" ADD VALUE 'guides-overview' BEFORE 'contact';
  ALTER TYPE "public"."enum__about_v_version_actions_link_page" ADD VALUE 'guides-overview' BEFORE 'contact';
  ALTER TYPE "public"."enum_how_it_works_actions_link_page" ADD VALUE 'guides-overview' BEFORE 'contact';
  ALTER TYPE "public"."enum__how_it_works_v_version_actions_link_page" ADD VALUE 'guides-overview' BEFORE 'contact';
  ALTER TYPE "public"."enum_faq_actions_link_page" ADD VALUE 'guides-overview' BEFORE 'contact';
  ALTER TYPE "public"."enum__faq_v_version_actions_link_page" ADD VALUE 'guides-overview' BEFORE 'contact';
  ALTER TYPE "public"."enum_contact_actions_link_page" ADD VALUE 'guides-overview' BEFORE 'contact';
  ALTER TYPE "public"."enum__contact_v_version_actions_link_page" ADD VALUE 'guides-overview' BEFORE 'contact';
  ALTER TYPE "public"."enum_impressum_actions_link_page" ADD VALUE 'guides-overview' BEFORE 'contact';
  ALTER TYPE "public"."enum__impressum_v_version_actions_link_page" ADD VALUE 'guides-overview' BEFORE 'contact';
  ALTER TYPE "public"."enum_privacy_actions_link_page" ADD VALUE 'guides-overview' BEFORE 'contact';
  ALTER TYPE "public"."enum__privacy_v_version_actions_link_page" ADD VALUE 'guides-overview' BEFORE 'contact';
  ALTER TYPE "public"."enum_terms_actions_link_page" ADD VALUE 'guides-overview' BEFORE 'contact';
  ALTER TYPE "public"."enum__terms_v_version_actions_link_page" ADD VALUE 'guides-overview' BEFORE 'contact';
  ALTER TYPE "public"."enum_navbar_items_children_link_page" ADD VALUE 'guides-overview' BEFORE 'contact';
  ALTER TYPE "public"."enum_navbar_items_link_page" ADD VALUE 'guides-overview' BEFORE 'contact';
  ALTER TYPE "public"."enum__navbar_v_version_items_children_link_page" ADD VALUE 'guides-overview' BEFORE 'contact';
  ALTER TYPE "public"."enum__navbar_v_version_items_link_page" ADD VALUE 'guides-overview' BEFORE 'contact';
  ALTER TYPE "public"."enum_footer_columns_links_link_page" ADD VALUE 'guides-overview' BEFORE 'contact';
  ALTER TYPE "public"."enum_footer_legal_links_link_page" ADD VALUE 'guides-overview' BEFORE 'contact';
  ALTER TYPE "public"."enum__footer_v_version_columns_links_link_page" ADD VALUE 'guides-overview' BEFORE 'contact';
  ALTER TYPE "public"."enum__footer_v_version_legal_links_link_page" ADD VALUE 'guides-overview' BEFORE 'contact';
  CREATE TABLE "guides_faq" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"question" varchar,
  	"answer" jsonb
  );
  
  CREATE TABLE "guides_sources" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"url" varchar
  );
  
  CREATE TABLE "guides" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"slug" varchar,
  	"published_at" timestamp(3) with time zone,
  	"reviewed_at" timestamp(3) with time zone,
  	"service_id" integer,
  	"author_id" integer,
  	"cover_id" integer,
  	"template_url" varchar,
  	"seo_image_id" integer,
  	"seo_no_index" boolean DEFAULT false,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"_status" "enum_guides_status" DEFAULT 'draft'
  );
  
  CREATE TABLE "guides_locales" (
  	"title" varchar,
  	"summary" varchar,
  	"body" jsonb,
  	"seo_title" varchar,
  	"seo_description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "_guides_v_version_faq" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"question" varchar,
  	"answer" jsonb,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_guides_v_version_sources" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"url" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_guides_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_slug" varchar,
  	"version_published_at" timestamp(3) with time zone,
  	"version_reviewed_at" timestamp(3) with time zone,
  	"version_service_id" integer,
  	"version_author_id" integer,
  	"version_cover_id" integer,
  	"version_template_url" varchar,
  	"version_seo_image_id" integer,
  	"version_seo_no_index" boolean DEFAULT false,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"version__status" "enum__guides_v_version_status" DEFAULT 'draft',
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"snapshot" boolean,
  	"published_locale" "enum__guides_v_published_locale",
  	"latest" boolean
  );
  
  CREATE TABLE "_guides_v_locales" (
  	"version_title" varchar,
  	"version_summary" varchar,
  	"version_body" jsonb,
  	"version_seo_title" varchar,
  	"version_seo_description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "authors_profiles" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"url" varchar NOT NULL
  );
  
  CREATE TABLE "authors" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"slug" varchar NOT NULL,
  	"photo_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "authors_locales" (
  	"role" varchar NOT NULL,
  	"bio" varchar NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "guides_overview_actions" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"appearance" "enum_guides_overview_actions_appearance" DEFAULT 'primary',
  	"link_type" "enum_guides_overview_actions_link_type" DEFAULT 'internal',
  	"link_page" "enum_guides_overview_actions_link_page",
  	"link_service_id" integer,
  	"link_url" varchar,
  	"link_new_tab" boolean DEFAULT false
  );
  
  CREATE TABLE "guides_overview_actions_locales" (
  	"label" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" varchar NOT NULL
  );
  
  CREATE TABLE "guides_overview" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"seo_image_id" integer,
  	"seo_no_index" boolean DEFAULT false,
  	"_status" "enum_guides_overview_status" DEFAULT 'draft',
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "guides_overview_locales" (
  	"eyebrow" varchar,
  	"title" varchar,
  	"subtitle" varchar,
  	"sections" jsonb,
  	"seo_title" varchar,
  	"seo_description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "_guides_overview_v_version_actions" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"appearance" "enum__guides_overview_v_version_actions_appearance" DEFAULT 'primary',
  	"link_type" "enum__guides_overview_v_version_actions_link_type" DEFAULT 'internal',
  	"link_page" "enum__guides_overview_v_version_actions_link_page",
  	"link_service_id" integer,
  	"link_url" varchar,
  	"link_new_tab" boolean DEFAULT false,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_guides_overview_v_version_actions_locales" (
  	"label" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "_guides_overview_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"version_seo_image_id" integer,
  	"version_seo_no_index" boolean DEFAULT false,
  	"version__status" "enum__guides_overview_v_version_status" DEFAULT 'draft',
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"snapshot" boolean,
  	"published_locale" "enum__guides_overview_v_published_locale",
  	"latest" boolean
  );
  
  CREATE TABLE "_guides_overview_v_locales" (
  	"version_eyebrow" varchar,
  	"version_title" varchar,
  	"version_subtitle" varchar,
  	"version_sections" jsonb,
  	"version_seo_title" varchar,
  	"version_seo_description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "guides_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "authors_id" integer;
  ALTER TABLE "guides_faq" ADD CONSTRAINT "guides_faq_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."guides"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "guides_sources" ADD CONSTRAINT "guides_sources_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."guides"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "guides" ADD CONSTRAINT "guides_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "guides" ADD CONSTRAINT "guides_author_id_authors_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."authors"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "guides" ADD CONSTRAINT "guides_cover_id_media_id_fk" FOREIGN KEY ("cover_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "guides" ADD CONSTRAINT "guides_seo_image_id_media_id_fk" FOREIGN KEY ("seo_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "guides_locales" ADD CONSTRAINT "guides_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."guides"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_guides_v_version_faq" ADD CONSTRAINT "_guides_v_version_faq_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_guides_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_guides_v_version_sources" ADD CONSTRAINT "_guides_v_version_sources_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_guides_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_guides_v" ADD CONSTRAINT "_guides_v_parent_id_guides_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."guides"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_guides_v" ADD CONSTRAINT "_guides_v_version_service_id_services_id_fk" FOREIGN KEY ("version_service_id") REFERENCES "public"."services"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_guides_v" ADD CONSTRAINT "_guides_v_version_author_id_authors_id_fk" FOREIGN KEY ("version_author_id") REFERENCES "public"."authors"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_guides_v" ADD CONSTRAINT "_guides_v_version_cover_id_media_id_fk" FOREIGN KEY ("version_cover_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_guides_v" ADD CONSTRAINT "_guides_v_version_seo_image_id_media_id_fk" FOREIGN KEY ("version_seo_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_guides_v_locales" ADD CONSTRAINT "_guides_v_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_guides_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "authors_profiles" ADD CONSTRAINT "authors_profiles_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."authors"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "authors" ADD CONSTRAINT "authors_photo_id_media_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "authors_locales" ADD CONSTRAINT "authors_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."authors"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "guides_overview_actions" ADD CONSTRAINT "guides_overview_actions_link_service_id_services_id_fk" FOREIGN KEY ("link_service_id") REFERENCES "public"."services"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "guides_overview_actions" ADD CONSTRAINT "guides_overview_actions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."guides_overview"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "guides_overview_actions_locales" ADD CONSTRAINT "guides_overview_actions_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."guides_overview_actions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "guides_overview" ADD CONSTRAINT "guides_overview_seo_image_id_media_id_fk" FOREIGN KEY ("seo_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "guides_overview_locales" ADD CONSTRAINT "guides_overview_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."guides_overview"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_guides_overview_v_version_actions" ADD CONSTRAINT "_guides_overview_v_version_actions_link_service_id_services_id_fk" FOREIGN KEY ("link_service_id") REFERENCES "public"."services"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_guides_overview_v_version_actions" ADD CONSTRAINT "_guides_overview_v_version_actions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_guides_overview_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_guides_overview_v_version_actions_locales" ADD CONSTRAINT "_guides_overview_v_version_actions_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_guides_overview_v_version_actions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_guides_overview_v" ADD CONSTRAINT "_guides_overview_v_version_seo_image_id_media_id_fk" FOREIGN KEY ("version_seo_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_guides_overview_v_locales" ADD CONSTRAINT "_guides_overview_v_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_guides_overview_v"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "guides_faq_order_idx" ON "guides_faq" USING btree ("_order");
  CREATE INDEX "guides_faq_parent_id_idx" ON "guides_faq" USING btree ("_parent_id");
  CREATE INDEX "guides_faq_locale_idx" ON "guides_faq" USING btree ("_locale");
  CREATE INDEX "guides_sources_order_idx" ON "guides_sources" USING btree ("_order");
  CREATE INDEX "guides_sources_parent_id_idx" ON "guides_sources" USING btree ("_parent_id");
  CREATE INDEX "guides_sources_locale_idx" ON "guides_sources" USING btree ("_locale");
  CREATE UNIQUE INDEX "guides_slug_idx" ON "guides" USING btree ("slug");
  CREATE INDEX "guides_service_idx" ON "guides" USING btree ("service_id");
  CREATE INDEX "guides_author_idx" ON "guides" USING btree ("author_id");
  CREATE INDEX "guides_cover_idx" ON "guides" USING btree ("cover_id");
  CREATE INDEX "guides_seo_seo_image_idx" ON "guides" USING btree ("seo_image_id");
  CREATE INDEX "guides_updated_at_idx" ON "guides" USING btree ("updated_at");
  CREATE INDEX "guides_created_at_idx" ON "guides" USING btree ("created_at");
  CREATE INDEX "guides__status_idx" ON "guides" USING btree ("_status");
  CREATE UNIQUE INDEX "guides_locales_locale_parent_id_unique" ON "guides_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "guides_locales_parent_id_idx" ON "guides_locales" USING btree ("_parent_id");
  CREATE INDEX "_guides_v_version_faq_order_idx" ON "_guides_v_version_faq" USING btree ("_order");
  CREATE INDEX "_guides_v_version_faq_parent_id_idx" ON "_guides_v_version_faq" USING btree ("_parent_id");
  CREATE INDEX "_guides_v_version_faq_locale_idx" ON "_guides_v_version_faq" USING btree ("_locale");
  CREATE INDEX "_guides_v_version_sources_order_idx" ON "_guides_v_version_sources" USING btree ("_order");
  CREATE INDEX "_guides_v_version_sources_parent_id_idx" ON "_guides_v_version_sources" USING btree ("_parent_id");
  CREATE INDEX "_guides_v_version_sources_locale_idx" ON "_guides_v_version_sources" USING btree ("_locale");
  CREATE INDEX "_guides_v_parent_idx" ON "_guides_v" USING btree ("parent_id");
  CREATE INDEX "_guides_v_version_version_slug_idx" ON "_guides_v" USING btree ("version_slug");
  CREATE INDEX "_guides_v_version_version_service_idx" ON "_guides_v" USING btree ("version_service_id");
  CREATE INDEX "_guides_v_version_version_author_idx" ON "_guides_v" USING btree ("version_author_id");
  CREATE INDEX "_guides_v_version_version_cover_idx" ON "_guides_v" USING btree ("version_cover_id");
  CREATE INDEX "_guides_v_version_seo_version_seo_image_idx" ON "_guides_v" USING btree ("version_seo_image_id");
  CREATE INDEX "_guides_v_version_version_updated_at_idx" ON "_guides_v" USING btree ("version_updated_at");
  CREATE INDEX "_guides_v_version_version_created_at_idx" ON "_guides_v" USING btree ("version_created_at");
  CREATE INDEX "_guides_v_version_version__status_idx" ON "_guides_v" USING btree ("version__status");
  CREATE INDEX "_guides_v_created_at_idx" ON "_guides_v" USING btree ("created_at");
  CREATE INDEX "_guides_v_updated_at_idx" ON "_guides_v" USING btree ("updated_at");
  CREATE INDEX "_guides_v_snapshot_idx" ON "_guides_v" USING btree ("snapshot");
  CREATE INDEX "_guides_v_published_locale_idx" ON "_guides_v" USING btree ("published_locale");
  CREATE INDEX "_guides_v_latest_idx" ON "_guides_v" USING btree ("latest");
  CREATE UNIQUE INDEX "_guides_v_locales_locale_parent_id_unique" ON "_guides_v_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "_guides_v_locales_parent_id_idx" ON "_guides_v_locales" USING btree ("_parent_id");
  CREATE INDEX "authors_profiles_order_idx" ON "authors_profiles" USING btree ("_order");
  CREATE INDEX "authors_profiles_parent_id_idx" ON "authors_profiles" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "authors_slug_idx" ON "authors" USING btree ("slug");
  CREATE INDEX "authors_photo_idx" ON "authors" USING btree ("photo_id");
  CREATE INDEX "authors_updated_at_idx" ON "authors" USING btree ("updated_at");
  CREATE INDEX "authors_created_at_idx" ON "authors" USING btree ("created_at");
  CREATE UNIQUE INDEX "authors_locales_locale_parent_id_unique" ON "authors_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "authors_locales_parent_id_idx" ON "authors_locales" USING btree ("_parent_id");
  CREATE INDEX "guides_overview_actions_order_idx" ON "guides_overview_actions" USING btree ("_order");
  CREATE INDEX "guides_overview_actions_parent_id_idx" ON "guides_overview_actions" USING btree ("_parent_id");
  CREATE INDEX "guides_overview_actions_link_link_service_idx" ON "guides_overview_actions" USING btree ("link_service_id");
  CREATE UNIQUE INDEX "guides_overview_actions_locales_locale_parent_id_unique" ON "guides_overview_actions_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "guides_overview_actions_locales_parent_id_idx" ON "guides_overview_actions_locales" USING btree ("_parent_id");
  CREATE INDEX "guides_overview_seo_seo_image_idx" ON "guides_overview" USING btree ("seo_image_id");
  CREATE INDEX "guides_overview__status_idx" ON "guides_overview" USING btree ("_status");
  CREATE UNIQUE INDEX "guides_overview_locales_locale_parent_id_unique" ON "guides_overview_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "guides_overview_locales_parent_id_idx" ON "guides_overview_locales" USING btree ("_parent_id");
  CREATE INDEX "_guides_overview_v_version_actions_order_idx" ON "_guides_overview_v_version_actions" USING btree ("_order");
  CREATE INDEX "_guides_overview_v_version_actions_parent_id_idx" ON "_guides_overview_v_version_actions" USING btree ("_parent_id");
  CREATE INDEX "_guides_overview_v_version_actions_link_link_service_idx" ON "_guides_overview_v_version_actions" USING btree ("link_service_id");
  CREATE UNIQUE INDEX "_guides_overview_v_version_actions_locales_locale_parent_id_" ON "_guides_overview_v_version_actions_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "_guides_overview_v_version_actions_locales_parent_id_idx" ON "_guides_overview_v_version_actions_locales" USING btree ("_parent_id");
  CREATE INDEX "_guides_overview_v_version_seo_version_seo_image_idx" ON "_guides_overview_v" USING btree ("version_seo_image_id");
  CREATE INDEX "_guides_overview_v_version_version__status_idx" ON "_guides_overview_v" USING btree ("version__status");
  CREATE INDEX "_guides_overview_v_created_at_idx" ON "_guides_overview_v" USING btree ("created_at");
  CREATE INDEX "_guides_overview_v_updated_at_idx" ON "_guides_overview_v" USING btree ("updated_at");
  CREATE INDEX "_guides_overview_v_snapshot_idx" ON "_guides_overview_v" USING btree ("snapshot");
  CREATE INDEX "_guides_overview_v_published_locale_idx" ON "_guides_overview_v" USING btree ("published_locale");
  CREATE INDEX "_guides_overview_v_latest_idx" ON "_guides_overview_v" USING btree ("latest");
  CREATE UNIQUE INDEX "_guides_overview_v_locales_locale_parent_id_unique" ON "_guides_overview_v_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "_guides_overview_v_locales_parent_id_idx" ON "_guides_overview_v_locales" USING btree ("_parent_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_guides_fk" FOREIGN KEY ("guides_id") REFERENCES "public"."guides"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_authors_fk" FOREIGN KEY ("authors_id") REFERENCES "public"."authors"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_guides_id_idx" ON "payload_locked_documents_rels" USING btree ("guides_id");
  CREATE INDEX "payload_locked_documents_rels_authors_id_idx" ON "payload_locked_documents_rels" USING btree ("authors_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "guides_faq" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "guides_sources" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "guides" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "guides_locales" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_guides_v_version_faq" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_guides_v_version_sources" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_guides_v" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_guides_v_locales" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "authors_profiles" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "authors" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "authors_locales" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "guides_overview_actions" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "guides_overview_actions_locales" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "guides_overview" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "guides_overview_locales" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_guides_overview_v_version_actions" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_guides_overview_v_version_actions_locales" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_guides_overview_v" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_guides_overview_v_locales" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "guides_faq" CASCADE;
  DROP TABLE "guides_sources" CASCADE;
  DROP TABLE "guides" CASCADE;
  DROP TABLE "guides_locales" CASCADE;
  DROP TABLE "_guides_v_version_faq" CASCADE;
  DROP TABLE "_guides_v_version_sources" CASCADE;
  DROP TABLE "_guides_v" CASCADE;
  DROP TABLE "_guides_v_locales" CASCADE;
  DROP TABLE "authors_profiles" CASCADE;
  DROP TABLE "authors" CASCADE;
  DROP TABLE "authors_locales" CASCADE;
  DROP TABLE "guides_overview_actions" CASCADE;
  DROP TABLE "guides_overview_actions_locales" CASCADE;
  DROP TABLE "guides_overview" CASCADE;
  DROP TABLE "guides_overview_locales" CASCADE;
  DROP TABLE "_guides_overview_v_version_actions" CASCADE;
  DROP TABLE "_guides_overview_v_version_actions_locales" CASCADE;
  DROP TABLE "_guides_overview_v" CASCADE;
  DROP TABLE "_guides_overview_v_locales" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_guides_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_authors_fk";
  
  ALTER TABLE "home_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_home_actions_link_page";
  CREATE TYPE "public"."enum_home_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "home_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_home_actions_link_page" USING "link_page"::"public"."enum_home_actions_link_page";
  ALTER TABLE "_home_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__home_v_version_actions_link_page";
  CREATE TYPE "public"."enum__home_v_version_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_home_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__home_v_version_actions_link_page" USING "link_page"::"public"."enum__home_v_version_actions_link_page";
  ALTER TABLE "services_overview_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_services_overview_actions_link_page";
  CREATE TYPE "public"."enum_services_overview_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "services_overview_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_services_overview_actions_link_page" USING "link_page"::"public"."enum_services_overview_actions_link_page";
  ALTER TABLE "_services_overview_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__services_overview_v_version_actions_link_page";
  CREATE TYPE "public"."enum__services_overview_v_version_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_services_overview_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__services_overview_v_version_actions_link_page" USING "link_page"::"public"."enum__services_overview_v_version_actions_link_page";
  ALTER TABLE "pricing_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_pricing_actions_link_page";
  CREATE TYPE "public"."enum_pricing_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "pricing_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_pricing_actions_link_page" USING "link_page"::"public"."enum_pricing_actions_link_page";
  ALTER TABLE "_pricing_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__pricing_v_version_actions_link_page";
  CREATE TYPE "public"."enum__pricing_v_version_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_pricing_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__pricing_v_version_actions_link_page" USING "link_page"::"public"."enum__pricing_v_version_actions_link_page";
  ALTER TABLE "about_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_about_actions_link_page";
  CREATE TYPE "public"."enum_about_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "about_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_about_actions_link_page" USING "link_page"::"public"."enum_about_actions_link_page";
  ALTER TABLE "_about_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__about_v_version_actions_link_page";
  CREATE TYPE "public"."enum__about_v_version_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_about_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__about_v_version_actions_link_page" USING "link_page"::"public"."enum__about_v_version_actions_link_page";
  ALTER TABLE "how_it_works_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_how_it_works_actions_link_page";
  CREATE TYPE "public"."enum_how_it_works_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "how_it_works_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_how_it_works_actions_link_page" USING "link_page"::"public"."enum_how_it_works_actions_link_page";
  ALTER TABLE "_how_it_works_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__how_it_works_v_version_actions_link_page";
  CREATE TYPE "public"."enum__how_it_works_v_version_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_how_it_works_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__how_it_works_v_version_actions_link_page" USING "link_page"::"public"."enum__how_it_works_v_version_actions_link_page";
  ALTER TABLE "faq_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_faq_actions_link_page";
  CREATE TYPE "public"."enum_faq_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "faq_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_faq_actions_link_page" USING "link_page"::"public"."enum_faq_actions_link_page";
  ALTER TABLE "_faq_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__faq_v_version_actions_link_page";
  CREATE TYPE "public"."enum__faq_v_version_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_faq_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__faq_v_version_actions_link_page" USING "link_page"::"public"."enum__faq_v_version_actions_link_page";
  ALTER TABLE "contact_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_contact_actions_link_page";
  CREATE TYPE "public"."enum_contact_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "contact_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_contact_actions_link_page" USING "link_page"::"public"."enum_contact_actions_link_page";
  ALTER TABLE "_contact_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__contact_v_version_actions_link_page";
  CREATE TYPE "public"."enum__contact_v_version_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_contact_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__contact_v_version_actions_link_page" USING "link_page"::"public"."enum__contact_v_version_actions_link_page";
  ALTER TABLE "impressum_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_impressum_actions_link_page";
  CREATE TYPE "public"."enum_impressum_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "impressum_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_impressum_actions_link_page" USING "link_page"::"public"."enum_impressum_actions_link_page";
  ALTER TABLE "_impressum_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__impressum_v_version_actions_link_page";
  CREATE TYPE "public"."enum__impressum_v_version_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_impressum_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__impressum_v_version_actions_link_page" USING "link_page"::"public"."enum__impressum_v_version_actions_link_page";
  ALTER TABLE "privacy_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_privacy_actions_link_page";
  CREATE TYPE "public"."enum_privacy_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "privacy_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_privacy_actions_link_page" USING "link_page"::"public"."enum_privacy_actions_link_page";
  ALTER TABLE "_privacy_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__privacy_v_version_actions_link_page";
  CREATE TYPE "public"."enum__privacy_v_version_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_privacy_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__privacy_v_version_actions_link_page" USING "link_page"::"public"."enum__privacy_v_version_actions_link_page";
  ALTER TABLE "terms_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_terms_actions_link_page";
  CREATE TYPE "public"."enum_terms_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "terms_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_terms_actions_link_page" USING "link_page"::"public"."enum_terms_actions_link_page";
  ALTER TABLE "_terms_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__terms_v_version_actions_link_page";
  CREATE TYPE "public"."enum__terms_v_version_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_terms_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__terms_v_version_actions_link_page" USING "link_page"::"public"."enum__terms_v_version_actions_link_page";
  ALTER TABLE "navbar_items_children" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_navbar_items_children_link_page";
  CREATE TYPE "public"."enum_navbar_items_children_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "navbar_items_children" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_navbar_items_children_link_page" USING "link_page"::"public"."enum_navbar_items_children_link_page";
  ALTER TABLE "navbar_items" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_navbar_items_link_page";
  CREATE TYPE "public"."enum_navbar_items_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "navbar_items" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_navbar_items_link_page" USING "link_page"::"public"."enum_navbar_items_link_page";
  ALTER TABLE "_navbar_v_version_items_children" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__navbar_v_version_items_children_link_page";
  CREATE TYPE "public"."enum__navbar_v_version_items_children_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_navbar_v_version_items_children" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__navbar_v_version_items_children_link_page" USING "link_page"::"public"."enum__navbar_v_version_items_children_link_page";
  ALTER TABLE "_navbar_v_version_items" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__navbar_v_version_items_link_page";
  CREATE TYPE "public"."enum__navbar_v_version_items_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_navbar_v_version_items" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__navbar_v_version_items_link_page" USING "link_page"::"public"."enum__navbar_v_version_items_link_page";
  ALTER TABLE "footer_columns_links" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_footer_columns_links_link_page";
  CREATE TYPE "public"."enum_footer_columns_links_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "footer_columns_links" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_footer_columns_links_link_page" USING "link_page"::"public"."enum_footer_columns_links_link_page";
  ALTER TABLE "footer_legal_links" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_footer_legal_links_link_page";
  CREATE TYPE "public"."enum_footer_legal_links_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "footer_legal_links" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_footer_legal_links_link_page" USING "link_page"::"public"."enum_footer_legal_links_link_page";
  ALTER TABLE "_footer_v_version_columns_links" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__footer_v_version_columns_links_link_page";
  CREATE TYPE "public"."enum__footer_v_version_columns_links_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_footer_v_version_columns_links" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__footer_v_version_columns_links_link_page" USING "link_page"::"public"."enum__footer_v_version_columns_links_link_page";
  ALTER TABLE "_footer_v_version_legal_links" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__footer_v_version_legal_links_link_page";
  CREATE TYPE "public"."enum__footer_v_version_legal_links_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_footer_v_version_legal_links" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__footer_v_version_legal_links_link_page" USING "link_page"::"public"."enum__footer_v_version_legal_links_link_page";
  DROP INDEX "payload_locked_documents_rels_guides_id_idx";
  DROP INDEX "payload_locked_documents_rels_authors_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "guides_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "authors_id";
  DROP TYPE "public"."enum_guides_status";
  DROP TYPE "public"."enum__guides_v_version_status";
  DROP TYPE "public"."enum__guides_v_published_locale";
  DROP TYPE "public"."enum_guides_overview_actions_appearance";
  DROP TYPE "public"."enum_guides_overview_actions_link_type";
  DROP TYPE "public"."enum_guides_overview_actions_link_page";
  DROP TYPE "public"."enum_guides_overview_status";
  DROP TYPE "public"."enum__guides_overview_v_version_actions_appearance";
  DROP TYPE "public"."enum__guides_overview_v_version_actions_link_type";
  DROP TYPE "public"."enum__guides_overview_v_version_actions_link_page";
  DROP TYPE "public"."enum__guides_overview_v_version_status";
  DROP TYPE "public"."enum__guides_overview_v_published_locale";`)
}
