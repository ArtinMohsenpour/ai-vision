import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_products_state" AS ENUM('available', 'preparing');
  CREATE TYPE "public"."enum_products_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__products_v_version_state" AS ENUM('available', 'preparing');
  CREATE TYPE "public"."enum__products_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__products_v_published_locale" AS ENUM('de', 'en');
  CREATE TYPE "public"."enum_products_overview_actions_appearance" AS ENUM('primary', 'secondary');
  CREATE TYPE "public"."enum_products_overview_actions_link_type" AS ENUM('internal', 'external');
  CREATE TYPE "public"."enum_products_overview_actions_link_page" AS ENUM('home', 'services-overview', 'products-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  CREATE TYPE "public"."enum_products_overview_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__products_overview_v_version_actions_appearance" AS ENUM('primary', 'secondary');
  CREATE TYPE "public"."enum__products_overview_v_version_actions_link_type" AS ENUM('internal', 'external');
  CREATE TYPE "public"."enum__products_overview_v_version_actions_link_page" AS ENUM('home', 'services-overview', 'products-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  CREATE TYPE "public"."enum__products_overview_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__products_overview_v_published_locale" AS ENUM('de', 'en');
  ALTER TYPE "public"."enum_form_submissions_topic" ADD VALUE 'product' BEFORE 'existing';
  ALTER TYPE "public"."enum_home_actions_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum__home_v_version_actions_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum_services_overview_actions_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum__services_overview_v_version_actions_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum_pricing_actions_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum__pricing_v_version_actions_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum_about_actions_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum__about_v_version_actions_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum_how_it_works_actions_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum__how_it_works_v_version_actions_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum_faq_actions_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum__faq_v_version_actions_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum_guides_overview_actions_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum__guides_overview_v_version_actions_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum_contact_actions_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum__contact_v_version_actions_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum_impressum_actions_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum__impressum_v_version_actions_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum_privacy_actions_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum__privacy_v_version_actions_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum_terms_actions_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum__terms_v_version_actions_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum_navbar_items_children_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum_navbar_items_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum__navbar_v_version_items_children_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum__navbar_v_version_items_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum_footer_columns_links_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum_footer_legal_links_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum__footer_v_version_columns_links_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  ALTER TYPE "public"."enum__footer_v_version_legal_links_link_page" ADD VALUE 'products-overview' BEFORE 'pricing';
  CREATE TABLE "products" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"slug" varchar,
  	"state" "enum_products_state" DEFAULT 'preparing',
  	"sort_order" numeric DEFAULT 100,
  	"image_id" integer,
  	"seo_image_id" integer,
  	"seo_no_index" boolean DEFAULT false,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"_status" "enum_products_status" DEFAULT 'draft'
  );
  
  CREATE TABLE "products_locales" (
  	"title" varchar,
  	"audience" varchar,
  	"headline" varchar,
  	"summary" varchar,
  	"demo_url" varchar,
  	"demo_note" varchar,
  	"image_note" varchar,
  	"sections" jsonb,
  	"seo_title" varchar,
  	"seo_description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "_products_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_slug" varchar,
  	"version_state" "enum__products_v_version_state" DEFAULT 'preparing',
  	"version_sort_order" numeric DEFAULT 100,
  	"version_image_id" integer,
  	"version_seo_image_id" integer,
  	"version_seo_no_index" boolean DEFAULT false,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"version__status" "enum__products_v_version_status" DEFAULT 'draft',
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"snapshot" boolean,
  	"published_locale" "enum__products_v_published_locale",
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "_products_v_locales" (
  	"version_title" varchar,
  	"version_audience" varchar,
  	"version_headline" varchar,
  	"version_summary" varchar,
  	"version_demo_url" varchar,
  	"version_demo_note" varchar,
  	"version_image_note" varchar,
  	"version_sections" jsonb,
  	"version_seo_title" varchar,
  	"version_seo_description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "products_overview_actions" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"appearance" "enum_products_overview_actions_appearance" DEFAULT 'primary',
  	"link_type" "enum_products_overview_actions_link_type" DEFAULT 'internal',
  	"link_page" "enum_products_overview_actions_link_page",
  	"link_service_id" integer,
  	"link_product_id" integer,
  	"link_url" varchar,
  	"link_new_tab" boolean DEFAULT false
  );
  
  CREATE TABLE "products_overview_actions_locales" (
  	"label" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" varchar NOT NULL
  );
  
  CREATE TABLE "products_overview" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"seo_image_id" integer,
  	"seo_no_index" boolean DEFAULT false,
  	"_status" "enum_products_overview_status" DEFAULT 'draft',
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "products_overview_locales" (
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
  
  CREATE TABLE "_products_overview_v_version_actions" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"appearance" "enum__products_overview_v_version_actions_appearance" DEFAULT 'primary',
  	"link_type" "enum__products_overview_v_version_actions_link_type" DEFAULT 'internal',
  	"link_page" "enum__products_overview_v_version_actions_link_page",
  	"link_service_id" integer,
  	"link_product_id" integer,
  	"link_url" varchar,
  	"link_new_tab" boolean DEFAULT false,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_products_overview_v_version_actions_locales" (
  	"label" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "_products_overview_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"version_seo_image_id" integer,
  	"version_seo_no_index" boolean DEFAULT false,
  	"version__status" "enum__products_overview_v_version_status" DEFAULT 'draft',
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"snapshot" boolean,
  	"published_locale" "enum__products_overview_v_published_locale",
  	"latest" boolean
  );
  
  CREATE TABLE "_products_overview_v_locales" (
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
  
  ALTER TABLE "form_submissions" ADD COLUMN "product_title" varchar;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "products_id" integer;
  ALTER TABLE "home_actions" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "_home_v_version_actions" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "services_overview_actions" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "_services_overview_v_version_actions" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "pricing_actions" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "_pricing_v_version_actions" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "about_actions" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "_about_v_version_actions" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "how_it_works_actions" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "_how_it_works_v_version_actions" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "faq_actions" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "_faq_v_version_actions" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "guides_overview_actions" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "_guides_overview_v_version_actions" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "contact_actions" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "_contact_v_version_actions" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "impressum_actions" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "_impressum_v_version_actions" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "privacy_actions" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "_privacy_v_version_actions" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "terms_actions" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "_terms_v_version_actions" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "navbar_items_children" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "navbar_items" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "_navbar_v_version_items_children" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "_navbar_v_version_items" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "footer_columns_links" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "footer_legal_links" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "_footer_v_version_columns_links" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "_footer_v_version_legal_links" ADD COLUMN "link_product_id" integer;
  ALTER TABLE "products" ADD CONSTRAINT "products_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "products" ADD CONSTRAINT "products_seo_image_id_media_id_fk" FOREIGN KEY ("seo_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "products_locales" ADD CONSTRAINT "products_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_products_v" ADD CONSTRAINT "_products_v_parent_id_products_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_products_v" ADD CONSTRAINT "_products_v_version_image_id_media_id_fk" FOREIGN KEY ("version_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_products_v" ADD CONSTRAINT "_products_v_version_seo_image_id_media_id_fk" FOREIGN KEY ("version_seo_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_products_v_locales" ADD CONSTRAINT "_products_v_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_products_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "products_overview_actions" ADD CONSTRAINT "products_overview_actions_link_service_id_services_id_fk" FOREIGN KEY ("link_service_id") REFERENCES "public"."services"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "products_overview_actions" ADD CONSTRAINT "products_overview_actions_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "products_overview_actions" ADD CONSTRAINT "products_overview_actions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."products_overview"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "products_overview_actions_locales" ADD CONSTRAINT "products_overview_actions_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."products_overview_actions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "products_overview" ADD CONSTRAINT "products_overview_seo_image_id_media_id_fk" FOREIGN KEY ("seo_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "products_overview_locales" ADD CONSTRAINT "products_overview_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."products_overview"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_products_overview_v_version_actions" ADD CONSTRAINT "_products_overview_v_version_actions_link_service_id_services_id_fk" FOREIGN KEY ("link_service_id") REFERENCES "public"."services"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_products_overview_v_version_actions" ADD CONSTRAINT "_products_overview_v_version_actions_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_products_overview_v_version_actions" ADD CONSTRAINT "_products_overview_v_version_actions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_products_overview_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_products_overview_v_version_actions_locales" ADD CONSTRAINT "_products_overview_v_version_actions_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_products_overview_v_version_actions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_products_overview_v" ADD CONSTRAINT "_products_overview_v_version_seo_image_id_media_id_fk" FOREIGN KEY ("version_seo_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_products_overview_v_locales" ADD CONSTRAINT "_products_overview_v_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_products_overview_v"("id") ON DELETE cascade ON UPDATE no action;
  CREATE UNIQUE INDEX "products_slug_idx" ON "products" USING btree ("slug");
  CREATE INDEX "products_sort_order_idx" ON "products" USING btree ("sort_order");
  CREATE INDEX "products_image_idx" ON "products" USING btree ("image_id");
  CREATE INDEX "products_seo_seo_image_idx" ON "products" USING btree ("seo_image_id");
  CREATE INDEX "products_updated_at_idx" ON "products" USING btree ("updated_at");
  CREATE INDEX "products_created_at_idx" ON "products" USING btree ("created_at");
  CREATE INDEX "products__status_idx" ON "products" USING btree ("_status");
  CREATE UNIQUE INDEX "products_locales_locale_parent_id_unique" ON "products_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "products_locales_parent_id_idx" ON "products_locales" USING btree ("_parent_id");
  CREATE INDEX "_products_v_parent_idx" ON "_products_v" USING btree ("parent_id");
  CREATE INDEX "_products_v_version_version_slug_idx" ON "_products_v" USING btree ("version_slug");
  CREATE INDEX "_products_v_version_version_sort_order_idx" ON "_products_v" USING btree ("version_sort_order");
  CREATE INDEX "_products_v_version_version_image_idx" ON "_products_v" USING btree ("version_image_id");
  CREATE INDEX "_products_v_version_seo_version_seo_image_idx" ON "_products_v" USING btree ("version_seo_image_id");
  CREATE INDEX "_products_v_version_version_updated_at_idx" ON "_products_v" USING btree ("version_updated_at");
  CREATE INDEX "_products_v_version_version_created_at_idx" ON "_products_v" USING btree ("version_created_at");
  CREATE INDEX "_products_v_version_version__status_idx" ON "_products_v" USING btree ("version__status");
  CREATE INDEX "_products_v_created_at_idx" ON "_products_v" USING btree ("created_at");
  CREATE INDEX "_products_v_updated_at_idx" ON "_products_v" USING btree ("updated_at");
  CREATE INDEX "_products_v_snapshot_idx" ON "_products_v" USING btree ("snapshot");
  CREATE INDEX "_products_v_published_locale_idx" ON "_products_v" USING btree ("published_locale");
  CREATE INDEX "_products_v_latest_idx" ON "_products_v" USING btree ("latest");
  CREATE INDEX "_products_v_autosave_idx" ON "_products_v" USING btree ("autosave");
  CREATE UNIQUE INDEX "_products_v_locales_locale_parent_id_unique" ON "_products_v_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "_products_v_locales_parent_id_idx" ON "_products_v_locales" USING btree ("_parent_id");
  CREATE INDEX "products_overview_actions_order_idx" ON "products_overview_actions" USING btree ("_order");
  CREATE INDEX "products_overview_actions_parent_id_idx" ON "products_overview_actions" USING btree ("_parent_id");
  CREATE INDEX "products_overview_actions_link_link_service_idx" ON "products_overview_actions" USING btree ("link_service_id");
  CREATE INDEX "products_overview_actions_link_link_product_idx" ON "products_overview_actions" USING btree ("link_product_id");
  CREATE UNIQUE INDEX "products_overview_actions_locales_locale_parent_id_unique" ON "products_overview_actions_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "products_overview_actions_locales_parent_id_idx" ON "products_overview_actions_locales" USING btree ("_parent_id");
  CREATE INDEX "products_overview_seo_seo_image_idx" ON "products_overview" USING btree ("seo_image_id");
  CREATE INDEX "products_overview__status_idx" ON "products_overview" USING btree ("_status");
  CREATE UNIQUE INDEX "products_overview_locales_locale_parent_id_unique" ON "products_overview_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "products_overview_locales_parent_id_idx" ON "products_overview_locales" USING btree ("_parent_id");
  CREATE INDEX "_products_overview_v_version_actions_order_idx" ON "_products_overview_v_version_actions" USING btree ("_order");
  CREATE INDEX "_products_overview_v_version_actions_parent_id_idx" ON "_products_overview_v_version_actions" USING btree ("_parent_id");
  CREATE INDEX "_products_overview_v_version_actions_link_link_service_idx" ON "_products_overview_v_version_actions" USING btree ("link_service_id");
  CREATE INDEX "_products_overview_v_version_actions_link_link_product_idx" ON "_products_overview_v_version_actions" USING btree ("link_product_id");
  CREATE UNIQUE INDEX "_products_overview_v_version_actions_locales_locale_parent_i" ON "_products_overview_v_version_actions_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "_products_overview_v_version_actions_locales_parent_id_idx" ON "_products_overview_v_version_actions_locales" USING btree ("_parent_id");
  CREATE INDEX "_products_overview_v_version_seo_version_seo_image_idx" ON "_products_overview_v" USING btree ("version_seo_image_id");
  CREATE INDEX "_products_overview_v_version_version__status_idx" ON "_products_overview_v" USING btree ("version__status");
  CREATE INDEX "_products_overview_v_created_at_idx" ON "_products_overview_v" USING btree ("created_at");
  CREATE INDEX "_products_overview_v_updated_at_idx" ON "_products_overview_v" USING btree ("updated_at");
  CREATE INDEX "_products_overview_v_snapshot_idx" ON "_products_overview_v" USING btree ("snapshot");
  CREATE INDEX "_products_overview_v_published_locale_idx" ON "_products_overview_v" USING btree ("published_locale");
  CREATE INDEX "_products_overview_v_latest_idx" ON "_products_overview_v" USING btree ("latest");
  CREATE UNIQUE INDEX "_products_overview_v_locales_locale_parent_id_unique" ON "_products_overview_v_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "_products_overview_v_locales_parent_id_idx" ON "_products_overview_v_locales" USING btree ("_parent_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_products_fk" FOREIGN KEY ("products_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_actions" ADD CONSTRAINT "home_actions_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_home_v_version_actions" ADD CONSTRAINT "_home_v_version_actions_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "services_overview_actions" ADD CONSTRAINT "services_overview_actions_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_services_overview_v_version_actions" ADD CONSTRAINT "_services_overview_v_version_actions_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "pricing_actions" ADD CONSTRAINT "pricing_actions_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pricing_v_version_actions" ADD CONSTRAINT "_pricing_v_version_actions_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "about_actions" ADD CONSTRAINT "about_actions_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_about_v_version_actions" ADD CONSTRAINT "_about_v_version_actions_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "how_it_works_actions" ADD CONSTRAINT "how_it_works_actions_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_how_it_works_v_version_actions" ADD CONSTRAINT "_how_it_works_v_version_actions_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "faq_actions" ADD CONSTRAINT "faq_actions_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_faq_v_version_actions" ADD CONSTRAINT "_faq_v_version_actions_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "guides_overview_actions" ADD CONSTRAINT "guides_overview_actions_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_guides_overview_v_version_actions" ADD CONSTRAINT "_guides_overview_v_version_actions_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "contact_actions" ADD CONSTRAINT "contact_actions_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_contact_v_version_actions" ADD CONSTRAINT "_contact_v_version_actions_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "impressum_actions" ADD CONSTRAINT "impressum_actions_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_impressum_v_version_actions" ADD CONSTRAINT "_impressum_v_version_actions_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "privacy_actions" ADD CONSTRAINT "privacy_actions_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_privacy_v_version_actions" ADD CONSTRAINT "_privacy_v_version_actions_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "terms_actions" ADD CONSTRAINT "terms_actions_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_terms_v_version_actions" ADD CONSTRAINT "_terms_v_version_actions_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "navbar_items_children" ADD CONSTRAINT "navbar_items_children_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "navbar_items" ADD CONSTRAINT "navbar_items_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_navbar_v_version_items_children" ADD CONSTRAINT "_navbar_v_version_items_children_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_navbar_v_version_items" ADD CONSTRAINT "_navbar_v_version_items_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "footer_columns_links" ADD CONSTRAINT "footer_columns_links_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "footer_legal_links" ADD CONSTRAINT "footer_legal_links_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_footer_v_version_columns_links" ADD CONSTRAINT "_footer_v_version_columns_links_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_footer_v_version_legal_links" ADD CONSTRAINT "_footer_v_version_legal_links_link_product_id_products_id_fk" FOREIGN KEY ("link_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_products_id_idx" ON "payload_locked_documents_rels" USING btree ("products_id");
  CREATE INDEX "home_actions_link_link_product_idx" ON "home_actions" USING btree ("link_product_id");
  CREATE INDEX "_home_v_version_actions_link_link_product_idx" ON "_home_v_version_actions" USING btree ("link_product_id");
  CREATE INDEX "services_overview_actions_link_link_product_idx" ON "services_overview_actions" USING btree ("link_product_id");
  CREATE INDEX "_services_overview_v_version_actions_link_link_product_idx" ON "_services_overview_v_version_actions" USING btree ("link_product_id");
  CREATE INDEX "pricing_actions_link_link_product_idx" ON "pricing_actions" USING btree ("link_product_id");
  CREATE INDEX "_pricing_v_version_actions_link_link_product_idx" ON "_pricing_v_version_actions" USING btree ("link_product_id");
  CREATE INDEX "about_actions_link_link_product_idx" ON "about_actions" USING btree ("link_product_id");
  CREATE INDEX "_about_v_version_actions_link_link_product_idx" ON "_about_v_version_actions" USING btree ("link_product_id");
  CREATE INDEX "how_it_works_actions_link_link_product_idx" ON "how_it_works_actions" USING btree ("link_product_id");
  CREATE INDEX "_how_it_works_v_version_actions_link_link_product_idx" ON "_how_it_works_v_version_actions" USING btree ("link_product_id");
  CREATE INDEX "faq_actions_link_link_product_idx" ON "faq_actions" USING btree ("link_product_id");
  CREATE INDEX "_faq_v_version_actions_link_link_product_idx" ON "_faq_v_version_actions" USING btree ("link_product_id");
  CREATE INDEX "guides_overview_actions_link_link_product_idx" ON "guides_overview_actions" USING btree ("link_product_id");
  CREATE INDEX "_guides_overview_v_version_actions_link_link_product_idx" ON "_guides_overview_v_version_actions" USING btree ("link_product_id");
  CREATE INDEX "contact_actions_link_link_product_idx" ON "contact_actions" USING btree ("link_product_id");
  CREATE INDEX "_contact_v_version_actions_link_link_product_idx" ON "_contact_v_version_actions" USING btree ("link_product_id");
  CREATE INDEX "impressum_actions_link_link_product_idx" ON "impressum_actions" USING btree ("link_product_id");
  CREATE INDEX "_impressum_v_version_actions_link_link_product_idx" ON "_impressum_v_version_actions" USING btree ("link_product_id");
  CREATE INDEX "privacy_actions_link_link_product_idx" ON "privacy_actions" USING btree ("link_product_id");
  CREATE INDEX "_privacy_v_version_actions_link_link_product_idx" ON "_privacy_v_version_actions" USING btree ("link_product_id");
  CREATE INDEX "terms_actions_link_link_product_idx" ON "terms_actions" USING btree ("link_product_id");
  CREATE INDEX "_terms_v_version_actions_link_link_product_idx" ON "_terms_v_version_actions" USING btree ("link_product_id");
  CREATE INDEX "navbar_items_children_link_link_product_idx" ON "navbar_items_children" USING btree ("link_product_id");
  CREATE INDEX "navbar_items_link_link_product_idx" ON "navbar_items" USING btree ("link_product_id");
  CREATE INDEX "_navbar_v_version_items_children_link_link_product_idx" ON "_navbar_v_version_items_children" USING btree ("link_product_id");
  CREATE INDEX "_navbar_v_version_items_link_link_product_idx" ON "_navbar_v_version_items" USING btree ("link_product_id");
  CREATE INDEX "footer_columns_links_link_link_product_idx" ON "footer_columns_links" USING btree ("link_product_id");
  CREATE INDEX "footer_legal_links_link_link_product_idx" ON "footer_legal_links" USING btree ("link_product_id");
  CREATE INDEX "_footer_v_version_columns_links_link_link_product_idx" ON "_footer_v_version_columns_links" USING btree ("link_product_id");
  CREATE INDEX "_footer_v_version_legal_links_link_link_product_idx" ON "_footer_v_version_legal_links" USING btree ("link_product_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "products" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "products_locales" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_products_v" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_products_v_locales" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "products_overview_actions" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "products_overview_actions_locales" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "products_overview" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "products_overview_locales" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_products_overview_v_version_actions" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_products_overview_v_version_actions_locales" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_products_overview_v" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_products_overview_v_locales" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "products" CASCADE;
  DROP TABLE "products_locales" CASCADE;
  DROP TABLE "_products_v" CASCADE;
  DROP TABLE "_products_v_locales" CASCADE;
  DROP TABLE "products_overview_actions" CASCADE;
  DROP TABLE "products_overview_actions_locales" CASCADE;
  DROP TABLE "products_overview" CASCADE;
  DROP TABLE "products_overview_locales" CASCADE;
  DROP TABLE "_products_overview_v_version_actions" CASCADE;
  DROP TABLE "_products_overview_v_version_actions_locales" CASCADE;
  DROP TABLE "_products_overview_v" CASCADE;
  DROP TABLE "_products_overview_v_locales" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_products_fk";
  
  ALTER TABLE "home_actions" DROP CONSTRAINT IF EXISTS "home_actions_link_product_id_products_id_fk";
  
  ALTER TABLE "_home_v_version_actions" DROP CONSTRAINT IF EXISTS "_home_v_version_actions_link_product_id_products_id_fk";
  
  ALTER TABLE "services_overview_actions" DROP CONSTRAINT IF EXISTS "services_overview_actions_link_product_id_products_id_fk";
  
  ALTER TABLE "_services_overview_v_version_actions" DROP CONSTRAINT IF EXISTS "_services_overview_v_version_actions_link_product_id_products_id_fk";
  
  ALTER TABLE "pricing_actions" DROP CONSTRAINT IF EXISTS "pricing_actions_link_product_id_products_id_fk";
  
  ALTER TABLE "_pricing_v_version_actions" DROP CONSTRAINT IF EXISTS "_pricing_v_version_actions_link_product_id_products_id_fk";
  
  ALTER TABLE "about_actions" DROP CONSTRAINT IF EXISTS "about_actions_link_product_id_products_id_fk";
  
  ALTER TABLE "_about_v_version_actions" DROP CONSTRAINT IF EXISTS "_about_v_version_actions_link_product_id_products_id_fk";
  
  ALTER TABLE "how_it_works_actions" DROP CONSTRAINT IF EXISTS "how_it_works_actions_link_product_id_products_id_fk";
  
  ALTER TABLE "_how_it_works_v_version_actions" DROP CONSTRAINT IF EXISTS "_how_it_works_v_version_actions_link_product_id_products_id_fk";
  
  ALTER TABLE "faq_actions" DROP CONSTRAINT IF EXISTS "faq_actions_link_product_id_products_id_fk";
  
  ALTER TABLE "_faq_v_version_actions" DROP CONSTRAINT IF EXISTS "_faq_v_version_actions_link_product_id_products_id_fk";
  
  ALTER TABLE "guides_overview_actions" DROP CONSTRAINT IF EXISTS "guides_overview_actions_link_product_id_products_id_fk";
  
  ALTER TABLE "_guides_overview_v_version_actions" DROP CONSTRAINT IF EXISTS "_guides_overview_v_version_actions_link_product_id_products_id_fk";
  
  ALTER TABLE "contact_actions" DROP CONSTRAINT IF EXISTS "contact_actions_link_product_id_products_id_fk";
  
  ALTER TABLE "_contact_v_version_actions" DROP CONSTRAINT IF EXISTS "_contact_v_version_actions_link_product_id_products_id_fk";
  
  ALTER TABLE "impressum_actions" DROP CONSTRAINT IF EXISTS "impressum_actions_link_product_id_products_id_fk";
  
  ALTER TABLE "_impressum_v_version_actions" DROP CONSTRAINT IF EXISTS "_impressum_v_version_actions_link_product_id_products_id_fk";
  
  ALTER TABLE "privacy_actions" DROP CONSTRAINT IF EXISTS "privacy_actions_link_product_id_products_id_fk";
  
  ALTER TABLE "_privacy_v_version_actions" DROP CONSTRAINT IF EXISTS "_privacy_v_version_actions_link_product_id_products_id_fk";
  
  ALTER TABLE "terms_actions" DROP CONSTRAINT IF EXISTS "terms_actions_link_product_id_products_id_fk";
  
  ALTER TABLE "_terms_v_version_actions" DROP CONSTRAINT IF EXISTS "_terms_v_version_actions_link_product_id_products_id_fk";
  
  ALTER TABLE "navbar_items_children" DROP CONSTRAINT IF EXISTS "navbar_items_children_link_product_id_products_id_fk";
  
  ALTER TABLE "navbar_items" DROP CONSTRAINT IF EXISTS "navbar_items_link_product_id_products_id_fk";
  
  ALTER TABLE "_navbar_v_version_items_children" DROP CONSTRAINT IF EXISTS "_navbar_v_version_items_children_link_product_id_products_id_fk";
  
  ALTER TABLE "_navbar_v_version_items" DROP CONSTRAINT IF EXISTS "_navbar_v_version_items_link_product_id_products_id_fk";
  
  ALTER TABLE "footer_columns_links" DROP CONSTRAINT IF EXISTS "footer_columns_links_link_product_id_products_id_fk";
  
  ALTER TABLE "footer_legal_links" DROP CONSTRAINT IF EXISTS "footer_legal_links_link_product_id_products_id_fk";
  
  ALTER TABLE "_footer_v_version_columns_links" DROP CONSTRAINT IF EXISTS "_footer_v_version_columns_links_link_product_id_products_id_fk";
  
  ALTER TABLE "_footer_v_version_legal_links" DROP CONSTRAINT IF EXISTS "_footer_v_version_legal_links_link_product_id_products_id_fk";
  
  -- The old lists do not know the new values, so rows that use them let go of them first.
  UPDATE "form_submissions" SET "topic" = 'other' WHERE "topic" = 'product';
  DO $$
  DECLARE link record;
  BEGIN
    FOR link IN SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND udt_name LIKE 'enum%link_page'
    LOOP
      EXECUTE format('UPDATE %I SET %I = NULL WHERE %I::text = ''products-overview''',
        link.table_name, link.column_name, link.column_name);
    END LOOP;
  END $$;
  ALTER TABLE "form_submissions" ALTER COLUMN "topic" SET DATA TYPE text;
  DROP TYPE "public"."enum_form_submissions_topic";
  CREATE TYPE "public"."enum_form_submissions_topic" AS ENUM('project', 'existing', 'other');
  ALTER TABLE "form_submissions" ALTER COLUMN "topic" SET DATA TYPE "public"."enum_form_submissions_topic" USING "topic"::"public"."enum_form_submissions_topic";
  ALTER TABLE "home_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_home_actions_link_page";
  CREATE TYPE "public"."enum_home_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "home_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_home_actions_link_page" USING "link_page"::"public"."enum_home_actions_link_page";
  ALTER TABLE "_home_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__home_v_version_actions_link_page";
  CREATE TYPE "public"."enum__home_v_version_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_home_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__home_v_version_actions_link_page" USING "link_page"::"public"."enum__home_v_version_actions_link_page";
  ALTER TABLE "services_overview_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_services_overview_actions_link_page";
  CREATE TYPE "public"."enum_services_overview_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "services_overview_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_services_overview_actions_link_page" USING "link_page"::"public"."enum_services_overview_actions_link_page";
  ALTER TABLE "_services_overview_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__services_overview_v_version_actions_link_page";
  CREATE TYPE "public"."enum__services_overview_v_version_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_services_overview_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__services_overview_v_version_actions_link_page" USING "link_page"::"public"."enum__services_overview_v_version_actions_link_page";
  ALTER TABLE "pricing_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_pricing_actions_link_page";
  CREATE TYPE "public"."enum_pricing_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "pricing_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_pricing_actions_link_page" USING "link_page"::"public"."enum_pricing_actions_link_page";
  ALTER TABLE "_pricing_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__pricing_v_version_actions_link_page";
  CREATE TYPE "public"."enum__pricing_v_version_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_pricing_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__pricing_v_version_actions_link_page" USING "link_page"::"public"."enum__pricing_v_version_actions_link_page";
  ALTER TABLE "about_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_about_actions_link_page";
  CREATE TYPE "public"."enum_about_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "about_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_about_actions_link_page" USING "link_page"::"public"."enum_about_actions_link_page";
  ALTER TABLE "_about_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__about_v_version_actions_link_page";
  CREATE TYPE "public"."enum__about_v_version_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_about_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__about_v_version_actions_link_page" USING "link_page"::"public"."enum__about_v_version_actions_link_page";
  ALTER TABLE "how_it_works_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_how_it_works_actions_link_page";
  CREATE TYPE "public"."enum_how_it_works_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "how_it_works_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_how_it_works_actions_link_page" USING "link_page"::"public"."enum_how_it_works_actions_link_page";
  ALTER TABLE "_how_it_works_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__how_it_works_v_version_actions_link_page";
  CREATE TYPE "public"."enum__how_it_works_v_version_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_how_it_works_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__how_it_works_v_version_actions_link_page" USING "link_page"::"public"."enum__how_it_works_v_version_actions_link_page";
  ALTER TABLE "faq_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_faq_actions_link_page";
  CREATE TYPE "public"."enum_faq_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "faq_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_faq_actions_link_page" USING "link_page"::"public"."enum_faq_actions_link_page";
  ALTER TABLE "_faq_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__faq_v_version_actions_link_page";
  CREATE TYPE "public"."enum__faq_v_version_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_faq_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__faq_v_version_actions_link_page" USING "link_page"::"public"."enum__faq_v_version_actions_link_page";
  ALTER TABLE "guides_overview_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_guides_overview_actions_link_page";
  CREATE TYPE "public"."enum_guides_overview_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "guides_overview_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_guides_overview_actions_link_page" USING "link_page"::"public"."enum_guides_overview_actions_link_page";
  ALTER TABLE "_guides_overview_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__guides_overview_v_version_actions_link_page";
  CREATE TYPE "public"."enum__guides_overview_v_version_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_guides_overview_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__guides_overview_v_version_actions_link_page" USING "link_page"::"public"."enum__guides_overview_v_version_actions_link_page";
  ALTER TABLE "contact_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_contact_actions_link_page";
  CREATE TYPE "public"."enum_contact_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "contact_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_contact_actions_link_page" USING "link_page"::"public"."enum_contact_actions_link_page";
  ALTER TABLE "_contact_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__contact_v_version_actions_link_page";
  CREATE TYPE "public"."enum__contact_v_version_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_contact_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__contact_v_version_actions_link_page" USING "link_page"::"public"."enum__contact_v_version_actions_link_page";
  ALTER TABLE "impressum_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_impressum_actions_link_page";
  CREATE TYPE "public"."enum_impressum_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "impressum_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_impressum_actions_link_page" USING "link_page"::"public"."enum_impressum_actions_link_page";
  ALTER TABLE "_impressum_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__impressum_v_version_actions_link_page";
  CREATE TYPE "public"."enum__impressum_v_version_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_impressum_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__impressum_v_version_actions_link_page" USING "link_page"::"public"."enum__impressum_v_version_actions_link_page";
  ALTER TABLE "privacy_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_privacy_actions_link_page";
  CREATE TYPE "public"."enum_privacy_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "privacy_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_privacy_actions_link_page" USING "link_page"::"public"."enum_privacy_actions_link_page";
  ALTER TABLE "_privacy_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__privacy_v_version_actions_link_page";
  CREATE TYPE "public"."enum__privacy_v_version_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_privacy_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__privacy_v_version_actions_link_page" USING "link_page"::"public"."enum__privacy_v_version_actions_link_page";
  ALTER TABLE "terms_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_terms_actions_link_page";
  CREATE TYPE "public"."enum_terms_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "terms_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_terms_actions_link_page" USING "link_page"::"public"."enum_terms_actions_link_page";
  ALTER TABLE "_terms_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__terms_v_version_actions_link_page";
  CREATE TYPE "public"."enum__terms_v_version_actions_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_terms_v_version_actions" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__terms_v_version_actions_link_page" USING "link_page"::"public"."enum__terms_v_version_actions_link_page";
  ALTER TABLE "navbar_items_children" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_navbar_items_children_link_page";
  CREATE TYPE "public"."enum_navbar_items_children_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "navbar_items_children" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_navbar_items_children_link_page" USING "link_page"::"public"."enum_navbar_items_children_link_page";
  ALTER TABLE "navbar_items" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_navbar_items_link_page";
  CREATE TYPE "public"."enum_navbar_items_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "navbar_items" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_navbar_items_link_page" USING "link_page"::"public"."enum_navbar_items_link_page";
  ALTER TABLE "_navbar_v_version_items_children" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__navbar_v_version_items_children_link_page";
  CREATE TYPE "public"."enum__navbar_v_version_items_children_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_navbar_v_version_items_children" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__navbar_v_version_items_children_link_page" USING "link_page"::"public"."enum__navbar_v_version_items_children_link_page";
  ALTER TABLE "_navbar_v_version_items" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__navbar_v_version_items_link_page";
  CREATE TYPE "public"."enum__navbar_v_version_items_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_navbar_v_version_items" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__navbar_v_version_items_link_page" USING "link_page"::"public"."enum__navbar_v_version_items_link_page";
  ALTER TABLE "footer_columns_links" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_footer_columns_links_link_page";
  CREATE TYPE "public"."enum_footer_columns_links_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "footer_columns_links" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_footer_columns_links_link_page" USING "link_page"::"public"."enum_footer_columns_links_link_page";
  ALTER TABLE "footer_legal_links" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum_footer_legal_links_link_page";
  CREATE TYPE "public"."enum_footer_legal_links_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "footer_legal_links" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum_footer_legal_links_link_page" USING "link_page"::"public"."enum_footer_legal_links_link_page";
  ALTER TABLE "_footer_v_version_columns_links" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__footer_v_version_columns_links_link_page";
  CREATE TYPE "public"."enum__footer_v_version_columns_links_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_footer_v_version_columns_links" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__footer_v_version_columns_links_link_page" USING "link_page"::"public"."enum__footer_v_version_columns_links_link_page";
  ALTER TABLE "_footer_v_version_legal_links" ALTER COLUMN "link_page" SET DATA TYPE text;
  DROP TYPE "public"."enum__footer_v_version_legal_links_link_page";
  CREATE TYPE "public"."enum__footer_v_version_legal_links_link_page" AS ENUM('home', 'services-overview', 'pricing', 'about', 'how-it-works', 'faq', 'guides-overview', 'contact', 'impressum', 'privacy', 'terms');
  ALTER TABLE "_footer_v_version_legal_links" ALTER COLUMN "link_page" SET DATA TYPE "public"."enum__footer_v_version_legal_links_link_page" USING "link_page"::"public"."enum__footer_v_version_legal_links_link_page";
  DROP INDEX "payload_locked_documents_rels_products_id_idx";
  DROP INDEX "home_actions_link_link_product_idx";
  DROP INDEX "_home_v_version_actions_link_link_product_idx";
  DROP INDEX "services_overview_actions_link_link_product_idx";
  DROP INDEX "_services_overview_v_version_actions_link_link_product_idx";
  DROP INDEX "pricing_actions_link_link_product_idx";
  DROP INDEX "_pricing_v_version_actions_link_link_product_idx";
  DROP INDEX "about_actions_link_link_product_idx";
  DROP INDEX "_about_v_version_actions_link_link_product_idx";
  DROP INDEX "how_it_works_actions_link_link_product_idx";
  DROP INDEX "_how_it_works_v_version_actions_link_link_product_idx";
  DROP INDEX "faq_actions_link_link_product_idx";
  DROP INDEX "_faq_v_version_actions_link_link_product_idx";
  DROP INDEX "guides_overview_actions_link_link_product_idx";
  DROP INDEX "_guides_overview_v_version_actions_link_link_product_idx";
  DROP INDEX "contact_actions_link_link_product_idx";
  DROP INDEX "_contact_v_version_actions_link_link_product_idx";
  DROP INDEX "impressum_actions_link_link_product_idx";
  DROP INDEX "_impressum_v_version_actions_link_link_product_idx";
  DROP INDEX "privacy_actions_link_link_product_idx";
  DROP INDEX "_privacy_v_version_actions_link_link_product_idx";
  DROP INDEX "terms_actions_link_link_product_idx";
  DROP INDEX "_terms_v_version_actions_link_link_product_idx";
  DROP INDEX "navbar_items_children_link_link_product_idx";
  DROP INDEX "navbar_items_link_link_product_idx";
  DROP INDEX "_navbar_v_version_items_children_link_link_product_idx";
  DROP INDEX "_navbar_v_version_items_link_link_product_idx";
  DROP INDEX "footer_columns_links_link_link_product_idx";
  DROP INDEX "footer_legal_links_link_link_product_idx";
  DROP INDEX "_footer_v_version_columns_links_link_link_product_idx";
  DROP INDEX "_footer_v_version_legal_links_link_link_product_idx";
  ALTER TABLE "form_submissions" DROP COLUMN "product_title";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "products_id";
  ALTER TABLE "home_actions" DROP COLUMN "link_product_id";
  ALTER TABLE "_home_v_version_actions" DROP COLUMN "link_product_id";
  ALTER TABLE "services_overview_actions" DROP COLUMN "link_product_id";
  ALTER TABLE "_services_overview_v_version_actions" DROP COLUMN "link_product_id";
  ALTER TABLE "pricing_actions" DROP COLUMN "link_product_id";
  ALTER TABLE "_pricing_v_version_actions" DROP COLUMN "link_product_id";
  ALTER TABLE "about_actions" DROP COLUMN "link_product_id";
  ALTER TABLE "_about_v_version_actions" DROP COLUMN "link_product_id";
  ALTER TABLE "how_it_works_actions" DROP COLUMN "link_product_id";
  ALTER TABLE "_how_it_works_v_version_actions" DROP COLUMN "link_product_id";
  ALTER TABLE "faq_actions" DROP COLUMN "link_product_id";
  ALTER TABLE "_faq_v_version_actions" DROP COLUMN "link_product_id";
  ALTER TABLE "guides_overview_actions" DROP COLUMN "link_product_id";
  ALTER TABLE "_guides_overview_v_version_actions" DROP COLUMN "link_product_id";
  ALTER TABLE "contact_actions" DROP COLUMN "link_product_id";
  ALTER TABLE "_contact_v_version_actions" DROP COLUMN "link_product_id";
  ALTER TABLE "impressum_actions" DROP COLUMN "link_product_id";
  ALTER TABLE "_impressum_v_version_actions" DROP COLUMN "link_product_id";
  ALTER TABLE "privacy_actions" DROP COLUMN "link_product_id";
  ALTER TABLE "_privacy_v_version_actions" DROP COLUMN "link_product_id";
  ALTER TABLE "terms_actions" DROP COLUMN "link_product_id";
  ALTER TABLE "_terms_v_version_actions" DROP COLUMN "link_product_id";
  ALTER TABLE "navbar_items_children" DROP COLUMN "link_product_id";
  ALTER TABLE "navbar_items" DROP COLUMN "link_product_id";
  ALTER TABLE "_navbar_v_version_items_children" DROP COLUMN "link_product_id";
  ALTER TABLE "_navbar_v_version_items" DROP COLUMN "link_product_id";
  ALTER TABLE "footer_columns_links" DROP COLUMN "link_product_id";
  ALTER TABLE "footer_legal_links" DROP COLUMN "link_product_id";
  ALTER TABLE "_footer_v_version_columns_links" DROP COLUMN "link_product_id";
  ALTER TABLE "_footer_v_version_legal_links" DROP COLUMN "link_product_id";
  DROP TYPE "public"."enum_products_state";
  DROP TYPE "public"."enum_products_status";
  DROP TYPE "public"."enum__products_v_version_state";
  DROP TYPE "public"."enum__products_v_version_status";
  DROP TYPE "public"."enum__products_v_published_locale";
  DROP TYPE "public"."enum_products_overview_actions_appearance";
  DROP TYPE "public"."enum_products_overview_actions_link_type";
  DROP TYPE "public"."enum_products_overview_actions_link_page";
  DROP TYPE "public"."enum_products_overview_status";
  DROP TYPE "public"."enum__products_overview_v_version_actions_appearance";
  DROP TYPE "public"."enum__products_overview_v_version_actions_link_type";
  DROP TYPE "public"."enum__products_overview_v_version_actions_link_page";
  DROP TYPE "public"."enum__products_overview_v_version_status";
  DROP TYPE "public"."enum__products_overview_v_published_locale";`)
}
