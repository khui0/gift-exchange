import { migrate } from "../helpers/database.ts";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { error } from "@sveltejs/kit";
import * as operators from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import ts from "typescript";
import * as z from "zod";
import * as schema from "../../src/lib/server/db/schema.ts";
import * as groupValidation from "../../src/lib/server/group-validation.ts";
import { swap } from "../../src/routes/api/group/[code]/match/swap.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;
type Event = {
  locals: { user?: { id: string }; session?: object };
  params: { code: string };
  request: Request;
};
type Handler = (event: Event) => Promise<Response>;

test("group mutations against PostgreSQL", async (t) => {
  assert.ok(databaseUrl);
  const schemaName = `group_test_${randomUUID().replaceAll("-", "")}`;
  const admin = postgres(databaseUrl, { max: 1, onnotice: () => {} });
  const options = {
    search_path: schemaName,
    application_name: schemaName,
    statement_timeout: 10000,
  };
  const client = postgres(databaseUrl, { max: 8, connection: options, onnotice: () => {} });
  const blocker = postgres(databaseUrl, {
    max: 1,
    connection: { search_path: schemaName, statement_timeout: 10000 },
    onnotice: () => {},
  });
  t.after(async () => {
    await Promise.all([client.end({ timeout: 2 }), blocker.end({ timeout: 2 })]);
    try {
      await admin.unsafe(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
    } finally {
      await admin.end({ timeout: 2 });
    }
  });
  await admin.unsafe(`CREATE SCHEMA "${schemaName}"`);
  await migrate(client, schemaName);
  const db = drizzle(client, { schema });
  const notifications: unknown[][] = [];
  const failedEmails = new Set<string>();
  function loadModule(path: string): Record<string, Handler> {
    const source = readFileSync(new URL(path, import.meta.url), "utf8");
    const code = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const module = { exports: {} };
    const require = (name: string) => {
      switch (name) {
        case "#lib/server/db/index.js":
          return { db };
        case "#lib/server/db/schema.js":
          return schema;
        case "@sveltejs/kit":
          return { error };
        case "drizzle-orm":
          return operators;
        case "zod":
          return z;
        case "#lib/server/group-validation.js":
          return groupValidation;
        case "$app/env/private":
          return { APP_URL: "http://localhost" };
        case "#lib/server/email.svelte.js":
          return {
            sendGroupNotification: async (...args: unknown[]) => {
              notifications.push(args);
              return (args[0] as { email: string }[])
                .filter((member) => !failedEmails.has(member.email))
                .map((member) => member.email);
            },
          };
        case "./swap.js":
          return { swap };
        default:
          throw new Error(`Unexpected test import: ${name}`);
      }
    };
    runInNewContext(code, { module, exports: module.exports, require, Response, Set });
    return module.exports as Record<string, Handler>;
  }
  const create = loadModule("../../src/routes/api/group/+server.ts");
  const post = loadModule("../../src/routes/api/group/[code]/post/+server.ts");
  const match = loadModule("../../src/routes/api/group/[code]/match/+server.ts");
  const member = loadModule("../../src/routes/api/group/[code]/user/+server.ts");
  const restriction = loadModule("../../src/routes/api/group/[code]/restriction/+server.ts");
  const event = (body: unknown = {}, userId = "owner", code = "current"): Event => ({
    locals: { user: { id: userId }, session: {} },
    params: { code },
    request: new Request("http://localhost", { method: "POST", body: JSON.stringify(body) }),
  });
  async function seed() {
    notifications.length = 0;
    failedEmails.clear();
    await client.unsafe('TRUNCATE "user" RESTART IDENTITY CASCADE');
    await client`INSERT INTO "user" (id, name, email) VALUES
        ('owner', 'Owner', 'owner@example.com'), ('alice', 'Alice', 'alice@example.com'),
        ('bob', 'Bob', 'bob@example.com'), ('newcomer', 'Newcomer', 'newcomer@example.com')`;
    await client`INSERT INTO swap_group (code, owner_id, name, description, closed) VALUES
        ('current', 'owner', 'Current group', '', false), ('other', 'owner', 'Other group', '', false)`;
    await client`INSERT INTO swap_group_member (group_id, user_id, message) VALUES
        (1, 'owner', ''), (1, 'alice', ''), (1, 'bob', '')`;
  }
  async function waitForBlocked(count: number) {
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      const [row] = await admin`SELECT count(*)::int AS count FROM pg_stat_activity
          WHERE application_name = ${schemaName} AND wait_event_type = 'Lock'`;
      if (row.count >= count) return;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.fail(`Expected ${count} requests to wait for a database lock`);
  }
  async function queuedRequests(lockSql: string, requests: (() => Promise<Response>)[]) {
    const pending: Promise<PromiseSettledResult<Response>>[] = [];
    await blocker.begin(async (tx) => {
      await tx.unsafe(lockSql);
      for (const request of requests) {
        pending.push(Promise.allSettled([request()]).then(([result]) => result));
        await waitForBlocked(pending.length);
      }
    });
    return Promise.all(pending);
  }
  function status(result: PromiseSettledResult<Response>) {
    return result.status === "fulfilled" ? result.value.status : result.reason.status;
  }
  const groupLock = "SELECT id FROM swap_group WHERE id = 1 FOR UPDATE";

  await t.test("parallel group creations cannot exceed five owned groups", async () => {
    await seed();
    await client`INSERT INTO swap_group (code, owner_id, name, description) VALUES
        ('third', 'owner', 'Third', ''), ('fourth', 'owner', 'Fourth', '')`;
    const results = await queuedRequests(
      "SELECT id FROM \"user\" WHERE id = 'owner' FOR UPDATE",
      Array.from(
        { length: 6 },
        (_, i) => () =>
          create.POST(event({ name: `Group ${i}`, description: "Description", pattern: 1 })),
      ),
    );
    assert.deepEqual(results.map(status).sort(), [201, 403, 403, 403, 403, 403]);
    const [row] =
      await client`SELECT count(*)::int AS count FROM swap_group WHERE owner_id = 'owner'`;
    assert.equal(row.count, 5);
  });

  await t.test("group creation rolls back if its membership insert fails", async () => {
    await seed();
    await client.unsafe(`CREATE FUNCTION reject_membership() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'Membership insert failed'; END $$;
        CREATE TRIGGER reject_membership BEFORE INSERT ON swap_group_member
        FOR EACH ROW EXECUTE FUNCTION reject_membership();`);
    try {
      await assert.rejects(
        create.POST(event({ name: "Failed group", description: "Description", pattern: 1 })),
      );
      const [row] = await client`SELECT count(*)::int AS count FROM swap_group`;
      assert.equal(row.count, 2);
    } finally {
      await client.unsafe(
        "DROP TRIGGER reject_membership ON swap_group_member; DROP FUNCTION reject_membership()",
      );
    }
  });

  await t.test("parallel posts by different members cannot exceed 500", async () => {
    await seed();
    await client`INSERT INTO swap_group_post (group_id, user_id, message)
        SELECT 1, 'owner', 'Post ' || n FROM generate_series(1, 499) AS n`;
    const results = await queuedRequests(
      groupLock,
      Array.from(
        { length: 6 },
        (_, i) => () => post.POST(event({ message: `Post ${i}` }, i % 2 ? "alice" : "bob")),
      ),
    );
    assert.deepEqual(results.map(status).sort(), [201, 409, 409, 409, 409, 409]);
    const [row] =
      await client`SELECT count(*)::int AS count FROM swap_group_post WHERE group_id = 1`;
    assert.equal(row.count, 500);
  });

  await t.test("parallel generation commits once and sends one notification batch", async () => {
    await seed();
    const results = await queuedRequests(
      groupLock,
      Array.from({ length: 6 }, () => () => match.POST(event())),
    );
    assert.deepEqual(results.map(status).sort(), [201, 409, 409, 409, 409, 409]);
    assert.equal(notifications.length, 1);
    const [row] = await client`SELECT count(*)::int AS count FROM swap_group_match`;
    assert.equal(row.count, 3);
    const original =
      await client`SELECT sender_id, recipient_id FROM swap_group_match ORDER BY sender_id`;
    await assert.rejects(match.POST(event()), { status: 409 });
    assert.deepEqual(
      await client`SELECT sender_id, recipient_id FROM swap_group_match ORDER BY sender_id`,
      original,
    );
    assert.equal(notifications.length, 1);
  });

  await t.test(
    "partial notification failures preserve the draw and concurrent retries send only pending emails",
    async () => {
      await seed();
      failedEmails.add("alice@example.com");
      const response = await match.POST(event());
      assert.equal(response.status, 201);
      assert.match((await response.json()).warning, /matches have been saved/);
      const assignments =
        await client`SELECT sender_id, recipient_id FROM swap_group_match ORDER BY sender_id`;
      const [group] = await client`SELECT closed FROM swap_group WHERE id = 1`;
      assert.equal(group.closed, true);
      const [sent] =
        await client`SELECT count(*)::int AS count FROM swap_group_match WHERE notified_at IS NOT NULL`;
      assert.equal(sent.count, 2);

      failedEmails.clear();
      const retries = await queuedRequests(
        groupLock,
        Array.from({ length: 4 }, () => () => match.PATCH(event())),
      );
      assert.deepEqual(retries.map(status), [200, 200, 200, 200]);
      assert.equal(notifications.length, 2);
      assert.deepEqual(
        (notifications[1][0] as { email: string }[]).map((member) => member.email),
        ["alice@example.com"],
      );
      assert.deepEqual(
        await client`SELECT sender_id, recipient_id FROM swap_group_match ORDER BY sender_id`,
        assignments,
      );
      await match.PATCH(event());
      assert.equal(notifications.length, 2);
    },
  );

  await t.test("reset rolls back reopening when clearing matches fails", async () => {
    await seed();
    await match.POST(event());
    await client.unsafe(`CREATE FUNCTION reject_match_delete() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'Match delete failed'; END $$;
        CREATE TRIGGER reject_match_delete BEFORE DELETE ON swap_group_match
        FOR EACH ROW EXECUTE FUNCTION reject_match_delete();`);
    try {
      await assert.rejects(match.DELETE(event()), { status: 500 });
      const [group] = await client`SELECT closed FROM swap_group WHERE id = 1`;
      assert.equal(group.closed, true);
      const [row] = await client`SELECT count(*)::int AS count FROM swap_group_match`;
      assert.equal(row.count, 3);
    } finally {
      await client.unsafe(
        "DROP TRIGGER reject_match_delete ON swap_group_match; DROP FUNCTION reject_match_delete()",
      );
    }
  });

  await t.test("reset reopens the group and permits generation again", async () => {
    await seed();
    await match.POST(event());
    assert.equal((await match.DELETE(event())).status, 201);
    const [group] = await client`SELECT closed FROM swap_group WHERE id = 1`;
    assert.equal(group.closed, false);
    const [row] = await client`SELECT count(*)::int AS count FROM swap_group_match`;
    assert.equal(row.count, 0);
    assert.equal((await match.POST(event())).status, 201);
    assert.equal(notifications.length, 2);
  });

  await t.test(
    "reset queued after generation clears its matches and reopens the group",
    async () => {
      await seed();
      const results = await queuedRequests(groupLock, [
        () => match.POST(event()),
        () => match.DELETE(event()),
      ]);
      assert.deepEqual(results.map(status), [201, 201]);
      const [group] = await client`SELECT closed FROM swap_group WHERE id = 1`;
      assert.equal(group.closed, false);
      const [row] = await client`SELECT count(*)::int AS count FROM swap_group_match`;
      assert.equal(row.count, 0);
      assert.equal(
        notifications.length,
        0,
        "A reset queued before notification delivery must not send obsolete results",
      );
    },
  );

  await t.test("parallel restriction saves replace rather than merge sets", async () => {
    await seed();
    const results = await queuedRequests(
      groupLock,
      ["alice", "bob"].map(
        (recipient) => () =>
          restriction.PUT(event({ senderId: "owner", restrictions: [`owner->${recipient}`] })),
      ),
    );
    assert.deepEqual(results.map(status), [201, 201]);
    const rows = await client`SELECT recipient_id FROM swap_group_restriction`;
    assert.equal(rows.length, 1);
    assert.equal(rows[0].recipient_id, "bob");
  });

  await t.test("clearing restrictions queued after a save leaves an empty set", async () => {
    await seed();
    const results = await queuedRequests(groupLock, [
      () => restriction.PUT(event({ senderId: "owner", restrictions: ["owner->alice"] })),
      () => restriction.PUT(event({ senderId: "owner", restrictions: [] })),
    ]);
    assert.deepEqual(results.map(status), [201, 201]);
    const [row] = await client`SELECT count(*)::int AS count FROM swap_group_restriction`;
    assert.equal(row.count, 0);
  });

  await t.test("a join queued before generation is included in the matches", async () => {
    await seed();
    const results = await queuedRequests(groupLock, [
      () => member.POST(event({}, "newcomer")),
      () => match.POST(event()),
    ]);
    assert.deepEqual(results.map(status), [201, 201]);
    const rows =
      await client`SELECT sender_id, recipient_id FROM swap_group_match ORDER BY sender_id`;
    assert.deepEqual(
      rows.map(({ sender_id }) => sender_id),
      ["alice", "bob", "newcomer", "owner"],
    );
    assert.deepEqual(rows.map(({ recipient_id }) => recipient_id).sort(), [
      "alice",
      "bob",
      "newcomer",
      "owner",
    ]);
  });

  await t.test("a join queued after generation is rejected", async () => {
    await seed();
    const results = await queuedRequests(groupLock, [
      () => match.POST(event()),
      () => member.POST(event({}, "newcomer")),
    ]);
    assert.deepEqual(results.map(status), [201, 403]);
    const [row] =
      await client`SELECT count(*)::int AS count FROM swap_group_member WHERE user_id = 'newcomer'`;
    assert.equal(row.count, 0);
  });

  await t.test("members cannot leave after matching but can leave after a reset", async () => {
    await seed();
    await match.POST(event());
    const pairs =
      await client`SELECT sender_id, recipient_id FROM swap_group_match ORDER BY sender_id`;
    await assert.rejects(member.DELETE(event({ userId: "alice" }, "alice")), { status: 403 });
    const [row] = await client`SELECT count(*)::int AS count FROM swap_group_member
      WHERE group_id = 1 AND user_id = 'alice'`;
    assert.equal(row.count, 1);
    assert.deepEqual(
      await client`SELECT sender_id, recipient_id FROM swap_group_match ORDER BY sender_id`,
      pairs,
    );
    await match.DELETE(event());
    assert.equal((await member.DELETE(event({ userId: "alice" }, "alice"))).status, 201);
    const [remaining] = await client`SELECT count(*)::int AS count FROM swap_group_member
      WHERE group_id = 1 AND user_id = 'alice'`;
    assert.equal(remaining.count, 0);
  });

  await t.test("a leave queued before generation is excluded from the matches", async () => {
    await seed();
    const results = await queuedRequests(groupLock, [
      () => member.DELETE(event({ userId: "alice" }, "alice")),
      () => match.POST(event()),
    ]);
    assert.deepEqual(results.map(status), [201, 201]);
    const rows =
      await client`SELECT sender_id, recipient_id FROM swap_group_match ORDER BY sender_id`;
    assert.deepEqual(
      rows.map(({ sender_id }) => sender_id),
      ["bob", "owner"],
    );
    assert.deepEqual(rows.map(({ recipient_id }) => recipient_id).sort(), ["bob", "owner"]);
  });

  await t.test("a leave queued after generation is rejected", async () => {
    await seed();
    const results = await queuedRequests(groupLock, [
      () => match.POST(event()),
      () => member.DELETE(event({ userId: "alice" }, "alice")),
    ]);
    assert.deepEqual(results.map(status), [201, 403]);
    const [row] = await client`SELECT count(*)::int AS count FROM swap_group_member
      WHERE group_id = 1 AND user_id = 'alice'`;
    assert.equal(row.count, 1);
  });

  await t.test("generation reads restriction saves queued before it", async () => {
    await seed();
    const results = await queuedRequests(groupLock, [
      () => restriction.PUT(event({ senderId: "owner", restrictions: ["owner->alice"] })),
      () => match.POST(event()),
    ]);
    assert.deepEqual(results.map(status), [201, 201]);
    const rows =
      await client`SELECT sender_id, recipient_id FROM swap_group_match ORDER BY sender_id`;
    assert.deepEqual(
      rows.map(({ sender_id, recipient_id }) => [sender_id, recipient_id]),
      [
        ["alice", "owner"],
        ["bob", "alice"],
        ["owner", "bob"],
      ],
    );
  });

  await t.test("restriction saves queued after generation are rejected", async () => {
    await seed();
    const results = await queuedRequests(groupLock, [
      () => match.POST(event()),
      () => restriction.PUT(event({ senderId: "owner", restrictions: ["owner->alice"] })),
    ]);
    assert.deepEqual(results.map(status), [201, 403]);
    const [row] = await client`SELECT count(*)::int AS count FROM swap_group_restriction`;
    assert.equal(row.count, 0);
  });

  await t.test("match and restriction writes still require the owner", async () => {
    await seed();
    for (const handler of [match.POST, match.PATCH, match.DELETE, restriction.PUT]) {
      await assert.rejects(handler({ ...event(), locals: {} }), { status: 401 });
      await assert.rejects(handler(event({ senderId: "alice", restrictions: [] }, "alice")), {
        status: 403,
      });
    }
    assert.equal(notifications.length, 0);
  });
});
