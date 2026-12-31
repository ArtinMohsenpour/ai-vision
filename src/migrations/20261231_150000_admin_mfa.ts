import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

/** Two-factor login for /admin. Outside the collections, so Payload's API never serves it. */
export async function up({ db }: MigrateUpArgs) {
  await db.execute(sql`
    CREATE TABLE rheino_auth.admin_mfa (
      user_id integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      secret text NOT NULL,
      last_step bigint NOT NULL,
      recovery_hashes text[] NOT NULL DEFAULT '{}',
      created_at timestamptz NOT NULL DEFAULT now()
    );
  `)
  // Sessions from before were made with a password alone: everybody signs in again.
  await db.execute(sql`DELETE FROM users_sessions`)
}

export async function down({ db }: MigrateDownArgs) {
  await db.execute(sql`DROP TABLE rheino_auth.admin_mfa`)
}
