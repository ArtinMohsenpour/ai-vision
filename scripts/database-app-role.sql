-- The website's own database user (docs/security.md): reads and writes rows, but can't create, change
-- or drop tables, read other databases' data or become an administrator. Migrations and backups keep
-- using the owner. Run as the owner, connected to the website's database:
--   psql "$OWNER_DATABASE_URL" -v app_password="'…'" -f scripts/database-app-role.sql
-- then use rheino_app in the website's DATABASE_URL. Safe to run again.
\set ON_ERROR_STOP on
SELECT 'CREATE ROLE rheino_app LOGIN' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'rheino_app') \gexec
ALTER ROLE rheino_app WITH PASSWORD :app_password NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION CONNECTION LIMIT 40;
SELECT format('REVOKE ALL ON DATABASE %I FROM PUBLIC', current_database()) \gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO rheino_app', current_database()) \gexec
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public, rheino_auth TO rheino_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public, rheino_auth TO rheino_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public, rheino_auth TO rheino_app;
-- The website never writes the list of migrations.
REVOKE INSERT, UPDATE, DELETE ON public.payload_migrations FROM rheino_app;
-- Tables of later migrations, made by the same owner.
ALTER DEFAULT PRIVILEGES IN SCHEMA public, rheino_auth GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO rheino_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public, rheino_auth GRANT USAGE, SELECT ON SEQUENCES TO rheino_app;
