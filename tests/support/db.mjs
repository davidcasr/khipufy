// A throwaway Postgres database with every migration applied, for tests that need no AWS.
// The Amplify backend provides the auth schema and the roles; a small stand-in does it here.
// Needs DATABASE_URL pointing at a Postgres 16 server with pgvector, as a superuser.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const MIGRATIONS = fileURLToPath(new URL("../../migrations/", import.meta.url));

// Only what the migrations and the tests touch: auth.uid() comes from the JWT subject.
const BACKEND_STAND_IN = `
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;
create schema auth;
create schema extensions;
create table auth."user" (id text primary key, name text);
create function auth.uid() returns text language sql stable
  as $f$ select nullif(current_setting('request.jwt.claim.sub', true), '') $f$;
grant usage on schema auth, extensions to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
`;

export const hasDatabase = Boolean(process.env.DATABASE_URL);

export async function createDatabase() {
  const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await admin.connect();
  const name = `khipufy_test_${Date.now().toString(36)}_${process.pid}`;
  await admin.query(`create database ${name}`);
  await admin.end();

  const url = new URL(process.env.DATABASE_URL);
  url.pathname = `/${name}`;
  const pool = new pg.Pool({ connectionString: url.toString(), max: 4 });
  await pool.query(BACKEND_STAND_IN);
  for (const file of readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort()) {
    const client = await pool.connect();
    try {
      // Each migration runs in one transaction, as the backend applies it.
      await client.query("begin");
      await client.query(readFileSync(join(MIGRATIONS, file), "utf8"));
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw new Error(`${file}: ${error.message}`);
    } finally {
      client.release();
    }
  }

  /** Runs fn inside a transaction as a role ('anon', 'authenticated', 'service_role'), then rolls back unless keep. */
  async function as(role, userId, fn, { keep = false } = {}) {
    const client = await pool.connect();
    try {
      await client.query("begin");
      await client.query(`set local role ${role}`);
      if (userId) await client.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
      const result = await fn((text, values) => client.query(text, values).then((r) => r.rows));
      await client.query(keep ? "commit" : "rollback");
      return result;
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }

  async function drop() {
    await pool.end();
    const again = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await again.connect();
    await again.query(`drop database if exists ${name} with (force)`);
    await again.end();
  }

  return { pool, as, drop, query: (text, values) => pool.query(text, values).then((r) => r.rows) };
}
