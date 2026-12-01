import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import type { TestContext } from "node:test";
import postgres, { type Sql } from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "../../src/lib/server/db/schema.ts";

const journal: { entries: { tag: string }[] } = JSON.parse(
  readFileSync(new URL("../../drizzle/meta/_journal.json", import.meta.url), "utf8"),
);
const migrations = journal.entries.map(
  ({ tag }) => new URL(`../../drizzle/${tag}.sql`, import.meta.url),
);

export async function migrate(client: Sql, schemaName: string) {
  for (const migration of migrations) {
    await client.unsafe(
      readFileSync(migration, "utf8").replaceAll('"public".', `"${schemaName}".`),
    );
  }
}

export async function testDatabase(t: TestContext) {
  const databaseUrl = process.env.TEST_DATABASE_URL;
  if (!databaseUrl)
    throw new Error(
      "Set TEST_DATABASE_URL to a disposable PostgreSQL database to run integration tests.",
    );
  const schemaName = `test_${randomUUID().replaceAll("-", "")}`;
  const admin = postgres(databaseUrl, { max: 1, onnotice() {} });
  const client = postgres(databaseUrl, {
    max: 5,
    connection: { search_path: schemaName, statement_timeout: 10000 },
    onnotice() {},
  });
  t.after(async () => {
    await client.end({ timeout: 2 });
    try {
      await admin.unsafe(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
    } finally {
      await admin.end({ timeout: 2 });
    }
  });
  await admin.unsafe(`CREATE SCHEMA "${schemaName}"`);
  await migrate(client, schemaName);
  return { client, db: drizzle(client, { schema }) };
}
