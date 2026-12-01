import { migrate } from "../helpers/database.ts";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import postgres from "postgres";

const databaseUrl = process.env.TEST_DATABASE_URL;
test("post edit timestamp migration against PostgreSQL", async (t) => {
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
  await migrate(client, schemaName);
  const [group] = await client`
      INSERT INTO swap_group (name, description, code)
      VALUES ('Test group', '', 'post-edit-test') RETURNING id
    `;

  await t.test("new posts start without an edit timestamp", async () => {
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
        SELECT edited_at = TIMESTAMP '2026-01-01 12:00:00' AS unchanged FROM swap_group_post WHERE id = ${post.id}
      `;
    assert.equal(stored.unchanged, true);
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
});
