/** Execute the exact production migration and RLS test in ephemeral PostgreSQL.
 * Auth is a deliberately small fixture, not Supabase Auth/JWT verification.
 * API reference: https://pglite.dev/docs/api
 */
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve, dirname } from "node:path";
import { createHash } from "node:crypto";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const migrationDir = resolve(root, "supabase/migrations");
const testPath = resolve(root, "supabase/tests/rls.sql");
const reportPath = resolve(root, "docs/rls-local.json");
const report = {
  timestamp: new Date().toISOString(),
  engine: "PGlite PostgreSQL WASM (ephemeral in-memory database)",
  scope:
    "Exact application migration and rollback RLS tests; fixture auth.users/auth.uid and local roles only.",
  limitations: [
    "Supabase Auth, OTP delivery and JWT signature verification are not exercised.",
    "Hosted Supabase grants, configuration, PostgREST and concurrency are not exercised.",
    "A local PASS does not establish live Supabase RLS deployment or cloud acceptance.",
  ],
  status: "FAIL",
  stages: [],
};
let db;
let stage = "initialize";
try {
  db = await PGlite.create();
  const version = await db.query("select version() as version");
  report.postgres_version = version.rows[0].version;
  stage = "auth_fixture";
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users (
      id uuid primary key,
      email text,
      email_confirmed_at timestamptz,
      raw_user_meta_data jsonb default '{}'::jsonb
    );
    create function auth.uid() returns uuid
    language sql stable as $$
      select (nullif(current_setting('request.jwt.claims', true),'')::jsonb ->> 'sub')::uuid;
    $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
  `);
  report.stages.push({ stage, status: "PASS" });
  stage = "exact_migration";
  const migrations = (await readdir(migrationDir)).filter((name) => name.endsWith(".sql")).sort();
  report.migrations = {};
  for (const name of migrations) {
    const migration = await readFile(resolve(migrationDir, name), "utf8");
    report.migrations[name] = createHash("sha256").update(migration).digest("hex");
    await db.exec(migration);
  }
  report.stages.push({ stage, status: "PASS" });
  stage = "exact_rls_tests";
  const tests = await readFile(testPath, "utf8");
  report.test_sha256 = createHash("sha256").update(tests).digest("hex");
  await db.exec(tests);
  report.stages.push({ stage, status: "PASS" });
  stage = "rollback_verification";
  const remaining = await db.query(
    "select count(*)::integer as count from auth.users",
  );
  if (remaining.rows[0].count !== 0)
    throw new Error("RLS test fixture accounts survived rollback");
  report.stages.push({ stage, status: "PASS" });
  report.status = "PASS";
  console.log(
    "PASS: exact migration, RLS assertions and rollback executed in local PostgreSQL.",
  );
} catch (error) {
  report.stages.push({
    stage,
    status: "FAIL",
    error: error.message,
    code: error.code ?? null,
  });
  console.error(`FAIL (${stage}): ${error.message}`);
  process.exitCode = 1;
} finally {
  if (db) await db.close();
  await writeFile(reportPath, JSON.stringify(report, null, 2) + "\n");
  console.log(`Report: ${reportPath}`);
}
