import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "services_ordering_questions" ADD COLUMN "is_hosting" boolean DEFAULT false;
  ALTER TABLE "_services_v_version_ordering_questions" ADD COLUMN "is_hosting" boolean DEFAULT false;
  ALTER TABLE "orders" ADD COLUMN "snapshot_hosting_monthly" numeric;
  ALTER TABLE "orders" ADD COLUMN "snapshot_hosting_yearly" numeric;
  ALTER TABLE "_orders_v" ADD COLUMN "version_snapshot_hosting_monthly" numeric;
  ALTER TABLE "_orders_v" ADD COLUMN "version_snapshot_hosting_yearly" numeric;

  UPDATE services_ordering_questions question SET is_hosting = true
  FROM services service
  WHERE service.id = question._parent_id AND service.slug IN ('websites', 'online-shop')
    AND EXISTS (
      SELECT 1 FROM services_ordering_questions_locales copy
      WHERE copy._parent_id = question.id AND lower(trim(copy.question)) IN ('domain und hosting', 'domain and hosting')
    );

  UPDATE _services_v_version_ordering_questions question SET is_hosting = true
  FROM _services_v version
  WHERE version.id = question._parent_id AND version.latest AND version.version_slug IN ('websites', 'online-shop')
    AND EXISTS (
      SELECT 1 FROM _services_v_version_ordering_questions_locales copy
      WHERE copy._parent_id = question.id AND lower(trim(copy.question)) IN ('domain und hosting', 'domain and hosting')
    );`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "services_ordering_questions" DROP COLUMN "is_hosting";
  ALTER TABLE "_services_v_version_ordering_questions" DROP COLUMN "is_hosting";
  ALTER TABLE "orders" DROP COLUMN "snapshot_hosting_monthly";
  ALTER TABLE "orders" DROP COLUMN "snapshot_hosting_yearly";
  ALTER TABLE "_orders_v" DROP COLUMN "version_snapshot_hosting_monthly";
  ALTER TABLE "_orders_v" DROP COLUMN "version_snapshot_hosting_yearly";`)
}
