import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_bills_vat_mode" ADD VALUE 'standard' BEFORE 'reverse_charge';
  ALTER TYPE "public"."enum_bills_vat_mode" ADD VALUE 'zero' BEFORE 'reverse_charge';
  ALTER TYPE "public"."enum__bills_v_version_vat_mode" ADD VALUE 'standard' BEFORE 'reverse_charge';
  ALTER TYPE "public"."enum__bills_v_version_vat_mode" ADD VALUE 'zero' BEFORE 'reverse_charge';`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "bills" ALTER COLUMN "vat_mode" SET DATA TYPE text;
  ALTER TABLE "bills" ALTER COLUMN "vat_mode" SET DEFAULT 'shop'::text;
  UPDATE "bills" SET "vat_mode" = 'shop' WHERE "vat_mode" IN ('standard', 'zero');
  DROP TYPE "public"."enum_bills_vat_mode";
  CREATE TYPE "public"."enum_bills_vat_mode" AS ENUM('shop', 'reverse_charge');
  ALTER TABLE "bills" ALTER COLUMN "vat_mode" SET DEFAULT 'shop'::"public"."enum_bills_vat_mode";
  ALTER TABLE "bills" ALTER COLUMN "vat_mode" SET DATA TYPE "public"."enum_bills_vat_mode" USING "vat_mode"::"public"."enum_bills_vat_mode";
  ALTER TABLE "_bills_v" ALTER COLUMN "version_vat_mode" SET DATA TYPE text;
  ALTER TABLE "_bills_v" ALTER COLUMN "version_vat_mode" SET DEFAULT 'shop'::text;
  UPDATE "_bills_v" SET "version_vat_mode" = 'shop' WHERE "version_vat_mode" IN ('standard', 'zero');
  DROP TYPE "public"."enum__bills_v_version_vat_mode";
  CREATE TYPE "public"."enum__bills_v_version_vat_mode" AS ENUM('shop', 'reverse_charge');
  ALTER TABLE "_bills_v" ALTER COLUMN "version_vat_mode" SET DEFAULT 'shop'::"public"."enum__bills_v_version_vat_mode";
  ALTER TABLE "_bills_v" ALTER COLUMN "version_vat_mode" SET DATA TYPE "public"."enum__bills_v_version_vat_mode" USING "version_vat_mode"::"public"."enum__bills_v_version_vat_mode";`)
}
