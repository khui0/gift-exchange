import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import postgres from "postgres";

const databaseUrl = process.env.TEST_DATABASE_URL;
const journal: { entries: { tag: string }[] } = JSON.parse(
  readFileSync(new URL("../drizzle/meta/_journal.json", import.meta.url), "utf8"),
);
const migrations = journal.entries.map(
  ({ tag }) => new URL(`../drizzle/${tag}.sql`, import.meta.url),
);

test("all journaled migrations are available", () => {
  assert.ok(migrations.length > 0);
  for (const migration of migrations) {
    assert.ok(readFileSync(migration, "utf8").trim().length > 0);
  }
});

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
    for (const migration of migrations) {
      await client.unsafe(
        readFileSync(migration, "utf8").replaceAll('"public".', `"${schemaName}".`),
      );
    }
    const [group] = await client`
      INSERT INTO swap_group (name, description, code)
      VALUES ('Test group', '', 'post-edit-test') RETURNING id
    `;

    await t.test("unedited posts have a nullable timestamp with no default", async () => {
      const [column] = await client`
        SELECT data_type, is_nullable, column_default FROM information_schema.columns
        WHERE table_schema = ${schemaName} AND table_name = 'swap_group_post' AND column_name = 'edited_at'
      `;
      assert.equal(column.data_type, "timestamp without time zone");
      assert.equal(column.is_nullable, "YES");
      assert.equal(column.column_default, null);
      const [post] = await client`
        INSERT INTO swap_group_post (group_id, user_id, message)
        VALUES (${group.id}, 'test-user', 'Unedited post') RETURNING edited_at
      `;
      assert.equal(post.edited_at, null);
    });

    await t.test("edited posts retain their supplied timestamps", async () => {
      const [post] = await client`
        INSERT INTO swap_group_post (group_id, user_id, message, edited_at)
        VALUES (${group.id}, 'test-user', 'Edited post', '2026-01-01 12:00:00')
        RETURNING id
      `;
      const [stored] = await client`
        SELECT edited_at::text FROM swap_group_post WHERE id = ${post.id}
      `;
      assert.equal(stored.edited_at, "2026-01-01 12:00:00");
    });

    await t.test("new match notifications remain pending until delivery is recorded", async () => {
      await client`INSERT INTO "user" (id, name, email) VALUES ('sender', 'Sender', 'sender@example.com'), ('recipient', 'Recipient', 'recipient@example.com')`;
      const [match] =
        await client`INSERT INTO swap_group_match (group_id, sender_id, recipient_id) VALUES (${group.id}, 'sender', 'recipient') RETURNING id, notified_at`;
      assert.equal(match.notified_at, null);
      await client`UPDATE swap_group_match SET notified_at = now() WHERE id = ${match.id}`;
      const [delivered] =
        await client`SELECT notified_at FROM swap_group_match WHERE id = ${match.id}`;
      assert.ok(delivered.notified_at instanceof Date);
    });
  },
);
