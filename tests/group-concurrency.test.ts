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
import * as schema from "../src/lib/server/db/schema.ts";
import { swap } from "../src/routes/api/group/[code]/match/swap.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;
type Event = {
  locals: { user?: { id: string }; session?: object };
  params: { code: string };
  request: Request;
  url: URL;
};
type Handler = (event: Event) => Promise<Response>;

test(
  "group mutations against PostgreSQL",
  { skip: databaseUrl ? false : "Set TEST_DATABASE_URL to run PostgreSQL transaction tests" },
  async (t) => {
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
    await client.unsafe(`
      CREATE TABLE "user" (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL);
      CREATE TABLE swap_group (
        id SERIAL PRIMARY KEY, code TEXT NOT NULL UNIQUE,
        owner_id TEXT REFERENCES "user"(id) ON DELETE SET NULL,
        name TEXT NOT NULL, description TEXT NOT NULL, banner INTEGER DEFAULT 1,
        closed BOOLEAN DEFAULT false,
        created_at TIMESTAMP NOT NULL DEFAULT now(), updated_at TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE TABLE swap_group_member (
        id SERIAL PRIMARY KEY,
        group_id INTEGER NOT NULL REFERENCES swap_group(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
        message TEXT NOT NULL, joined_at TIMESTAMP NOT NULL DEFAULT now(),
        UNIQUE(group_id, user_id)
      );
      CREATE TABLE swap_group_match (
        id SERIAL PRIMARY KEY,
        group_id INTEGER NOT NULL REFERENCES swap_group(id) ON DELETE CASCADE,
        sender_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
        recipient_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
        created_at TIMESTAMP NOT NULL DEFAULT now(), updated_at TIMESTAMP NOT NULL DEFAULT now(),
        UNIQUE(group_id, sender_id), UNIQUE(group_id, recipient_id)
      );
      CREATE TABLE swap_group_restriction (
        id SERIAL PRIMARY KEY,
        group_id INTEGER NOT NULL REFERENCES swap_group(id) ON DELETE CASCADE,
        sender_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
        recipient_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
        created_at TIMESTAMP NOT NULL DEFAULT now(), updated_at TIMESTAMP NOT NULL DEFAULT now(),
        UNIQUE(group_id, sender_id, recipient_id)
      );
      CREATE TABLE swap_group_post (
        id SERIAL PRIMARY KEY,
        group_id INTEGER NOT NULL REFERENCES swap_group(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL, message TEXT NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT now(), updated_at TIMESTAMP NOT NULL DEFAULT now()
      );
    `);
    const db = drizzle(client, { schema });
    const notifications: unknown[][] = [];
    const generationInputs: { members: string[]; restrictions: string[] }[] = [];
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
          case "#lib/server/group-posts.js":
            return loadModule("../src/lib/server/group-posts.ts");
          case "@sveltejs/kit":
            return { error };
          case "drizzle-orm":
            return operators;
          case "zod":
            return z;
          case "$app/env/private":
            return { APP_URL: "http://localhost" };
          case "#lib/server/email.js":
            return {
              sendGroupNotification: async (...args: unknown[]) => {
                notifications.push(args);
              },
            };
          case "./swap.js":
            return {
              swap: (members: string[], restrictions: Set<string>) => {
                generationInputs.push({ members: [...members], restrictions: [...restrictions] });
                return swap(members, restrictions);
              },
            };
          default:
            throw new Error(`Unexpected test import: ${name}`);
        }
      };
      runInNewContext(code, { module, exports: module.exports, require, Response, Set, Buffer });
      return module.exports as Record<string, Handler>;
    }
    const create = loadModule("../src/routes/api/group/+server.ts");
    const post = loadModule("../src/routes/api/group/[code]/post/+server.ts");
    const match = loadModule("../src/routes/api/group/[code]/match/+server.ts");
    const member = loadModule("../src/routes/api/group/[code]/user/+server.ts");
    const restriction = loadModule("../src/routes/api/group/[code]/restriction/+server.ts");
    const event = (body: unknown = {}, userId = "owner", code = "current"): Event => ({
      locals: { user: { id: userId }, session: {} },
      params: { code },
      request: new Request("http://localhost", { method: "POST", body: JSON.stringify(body) }),
      url: new URL(`http://localhost/api/group/${code}/post`),
    });
    async function seed() {
      notifications.length = 0;
      generationInputs.length = 0;
      await client.unsafe('TRUNCATE "user" RESTART IDENTITY CASCADE');
      await client`INSERT INTO "user" VALUES
        ('owner', 'Owner', 'owner@example.com'), ('alice', 'Alice', 'alice@example.com'),
        ('bob', 'Bob', 'bob@example.com'), ('newcomer', 'Newcomer', 'newcomer@example.com')`;
      await client`INSERT INTO swap_group (code, owner_id, name, description) VALUES
        ('current', 'owner', 'Current group', ''), ('other', 'owner', 'Other group', '')`;
      await client`INSERT INTO swap_group_member (group_id, user_id, message) VALUES
        (1, 'owner', ''), (1, 'alice', ''), (1, 'bob', '')`;
    }
    await t.test(
      "post cursors preserve PostgreSQL microseconds after boundary deletion",
      async () => {
        await seed();
        await client`INSERT INTO swap_group_post (group_id, user_id, message, created_at)
        SELECT 1, 'alice', 'Post ' || n,
          TIMESTAMP '2026-01-01 00:00:00' + n * INTERVAL '1 microsecond'
        FROM generate_series(1, 45) AS n`;
        const first = await (await post.GET(event())).json();
        assert.deepEqual(
          first.posts.map((item: { id: number }) => item.id),
          Array.from({ length: 20 }, (_, i) => 45 - i),
        );
        assert.equal(first.posts[0].createdAt, "2026-01-01T00:00:00.000Z");
        const cursor = JSON.parse(Buffer.from(first.nextCursor, "base64url").toString("utf8"));
        assert.equal(cursor.createdAt, "2026-01-01T00:00:00.000026");

        await client`DELETE FROM swap_group_post WHERE id = 26`;
        await client`INSERT INTO swap_group_post (group_id, user_id, message, created_at)
        VALUES (1, 'alice', 'New post', TIMESTAMP '2026-01-02')`;
        const request = event();
        request.url.searchParams.set("cursor", first.nextCursor);
        const second = await (await post.GET(request)).json();
        assert.deepEqual(
          second.posts.map((item: { id: number }) => item.id),
          Array.from({ length: 20 }, (_, i) => 25 - i),
        );
        request.url.searchParams.set("cursor", second.nextCursor);
        const third = await (await post.GET(request)).json();
        assert.deepEqual(
          third.posts.map((item: { id: number }) => item.id),
          [5, 4, 3, 2, 1],
        );
        assert.equal(third.nextCursor, null);
      },
    );

    await t.test("post cursors paginate equal PostgreSQL timestamps by ID", async () => {
      await seed();
      await client`INSERT INTO swap_group_post (group_id, user_id, message, created_at)
        SELECT 1, 'alice', 'Post ' || n, TIMESTAMP '2026-01-01 00:00:00.123456'
        FROM generate_series(1, 21) AS n`;
      const first = await (await post.GET(event())).json();
      const request = event();
      request.url.searchParams.set("cursor", first.nextCursor);
      const second = await (await post.GET(request)).json();
      assert.equal(first.posts.length, 20);
      assert.deepEqual(
        second.posts.map((item: { id: number }) => item.id),
        [1],
      );
      assert.equal(second.nextCursor, null);
    });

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
        assert.equal(notifications.length, 1);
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
      assert.ok(generationInputs[0].members.includes("newcomer"));
      const [row] = await client`SELECT count(*)::int AS count FROM swap_group_match`;
      assert.equal(row.count, 4);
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

    await t.test("generation reads restriction saves queued before it", async () => {
      await seed();
      const results = await queuedRequests(groupLock, [
        () => restriction.PUT(event({ senderId: "owner", restrictions: ["owner->alice"] })),
        () => match.POST(event()),
      ]);
      assert.deepEqual(results.map(status), [201, 201]);
      assert.deepEqual(generationInputs[0].restrictions, ["owner->alice"]);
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
      for (const handler of [match.POST, match.DELETE, restriction.PUT]) {
        await assert.rejects(handler({ ...event(), locals: {} }), { status: 401 });
        await assert.rejects(handler(event({ senderId: "alice", restrictions: [] }, "alice")), {
          status: 403,
        });
      }
      assert.equal(notifications.length, 0);
    });
  },
);
