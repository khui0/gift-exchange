import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import postgres from "postgres";

const databaseUrl = process.env.TEST_DATABASE_URL;
const migration = readFileSync(
  new URL("../drizzle/0010_post-edit-timestamp.sql", import.meta.url),
  "utf8",
);

test(
  "post edit timestamp migration against PostgreSQL",
  { skip: databaseUrl ? false : "Set TEST_DATABASE_URL to run PostgreSQL migration tests" },
  async (t) => {
    assert.ok(databaseUrl);
    const schemaName = `post_edit_test_${randomUUID().replaceAll("-", "")}`;
    const admin = postgres(databaseUrl, { max: 1, onnotice() {} });
    const client = postgres(databaseUrl, {
      max: 1,
      connection: { search_path: schemaName },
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

    await t.test("legacy booleans become null timestamps instead of epoch dates", async () => {
      await client.unsafe("CREATE TABLE swap_group_post (id SERIAL PRIMARY KEY)");
      for (const name of ["0008_luxuriant_wither", "0009_chubby_alex_wilder"]) {
        await client.unsafe(
          readFileSync(new URL(`../drizzle/${name}.sql`, import.meta.url), "utf8"),
        );
      }
      await client`INSERT INTO swap_group_post (edited_at) VALUES (false), (true), (NULL)`;
      await client.unsafe(migration);
      const [column] = await client`
        SELECT data_type, is_nullable, column_default FROM information_schema.columns
        WHERE table_schema = ${schemaName} AND table_name = 'swap_group_post' AND column_name = 'edited_at'
      `;
      assert.equal(column.data_type, "timestamp without time zone");
      assert.equal(column.is_nullable, "YES");
      assert.equal(column.column_default, null);
      const posts = await client`SELECT edited_at FROM swap_group_post`;
      assert.ok(posts.every((post) => post.edited_at === null));
      await client`INSERT INTO swap_group_post DEFAULT VALUES`;
      assert.equal(
        (await client`SELECT edited_at FROM swap_group_post WHERE id = 4`)[0].edited_at,
        null,
      );
    });

    await t.test("existing timestamps are preserved", async () => {
      await client.unsafe("DROP TABLE swap_group_post");
      await client.unsafe(
        "CREATE TABLE swap_group_post (edited_at TIMESTAMP DEFAULT now() NOT NULL)",
      );
      await client`INSERT INTO swap_group_post VALUES ('2026-01-01 12:00:00')`;
      await client.unsafe(migration);
      assert.equal(
        (await client`SELECT edited_at::text FROM swap_group_post`)[0].edited_at,
        "2026-01-01 12:00:00",
      );
      await client`INSERT INTO swap_group_post DEFAULT VALUES`;
      assert.equal(
        (
          await client`SELECT count(*)::int AS count FROM swap_group_post WHERE edited_at IS NULL`
        )[0].count,
        1,
      );
    });
  },
);
