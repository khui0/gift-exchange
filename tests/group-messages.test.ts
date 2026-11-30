import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test, { type TestContext } from "node:test";
import { runInNewContext } from "node:vm";
import { error } from "@sveltejs/kit";
import * as operators from "drizzle-orm";
import { drizzle, PgProxyTransaction } from "drizzle-orm/pg-proxy";
import { getTableConfig, PgDialect, type PgTable } from "drizzle-orm/pg-core";
import ts from "typescript";
import * as z from "zod";
import * as schema from "../src/lib/server/db/schema.ts";

type Member = { id: string; name: string };
type MessageMember = Member & { message: string };
type Post = { id: number; name: string | null; message: string };
type WishlistItem = Pick<
  typeof schema.swapGroupWishlistItem.$inferSelect,
  "id" | "name" | "url" | "notes" | "updatedAt"
>;
type Event = {
  locals: { user?: { id: string; name?: string }; session?: object };
  params: { code: string };
  request: { json: () => Promise<unknown> };
  url: URL;
};
type Handler = (event: Event) => Promise<Response>;
type Load = (event: Event) => Promise<{
  joined: {
    self: MessageMember & { wishlist: WishlistItem[] };
    members: Member[];
    match: MessageMember | null;
    posts: Post[];
    nextCursor: string | null;
  };
}>;

function fixture(t: TestContext) {
  const sqlite = new DatabaseSync(":memory:");
  t.after(() => sqlite.close());
  sqlite.function("to_char", { varargs: true }, (value) => {
    const [date, time = "00:00:00"] = String(value).replace("T", " ").split(" ");
    const [seconds, fraction = ""] = time.split(".");
    return `${date}T${seconds}.${fraction.padEnd(6, "0")}`;
  });
  const foreignKeys = (table: PgTable) =>
    getTableConfig(table).foreignKeys.map((key) => {
      const { columns, foreignTable, foreignColumns } = key.reference();
      return `FOREIGN KEY (${columns.map((column) => column.name).join(", ")})
        REFERENCES "${operators.getTableName(foreignTable)}" (${foreignColumns.map((column) => column.name).join(", ")})
        ON DELETE ${key.onDelete ?? "no action"}`;
    });
  // Exercise the routes' real Drizzle queries against disposable SQL data.
  sqlite.exec(`
    PRAGMA automatic_index=OFF;
    PRAGMA foreign_keys=ON;
    CREATE TABLE "user" (id TEXT PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE swap_group (id INTEGER PRIMARY KEY,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      owner_id TEXT${schema.swapGroup.ownerId.notNull ? " NOT NULL" : ""}, name TEXT NOT NULL,
      description TEXT NOT NULL, banner INTEGER DEFAULT 1, code TEXT NOT NULL UNIQUE, closed INTEGER
      ${foreignKeys(schema.swapGroup)
        .map((key) => `, ${key}`)
        .join("\n")});
    CREATE TABLE swap_group_member (id INTEGER PRIMARY KEY,
      joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      group_id INTEGER NOT NULL REFERENCES swap_group(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE, message TEXT NOT NULL,
      UNIQUE(group_id, user_id));
    CREATE TABLE swap_group_match (id INTEGER PRIMARY KEY, created_at TEXT,
      updated_at TEXT, group_id INTEGER, sender_id TEXT, recipient_id TEXT);
    CREATE TABLE swap_group_restriction (id INTEGER PRIMARY KEY, created_at TEXT,
      updated_at TEXT, group_id INTEGER, sender_id TEXT, recipient_id TEXT);
    CREATE TABLE swap_group_post (
      id INTEGER PRIMARY KEY,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      group_id INTEGER NOT NULL,
      user_id TEXT NOT NULL,
      message TEXT NOT NULL,
      ${foreignKeys(schema.swapGroupPost).join(",\n")}
    );
    CREATE TABLE swap_group_wishlist_item (
      id INTEGER PRIMARY KEY,
      member_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      url TEXT,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      ${foreignKeys(schema.swapGroupWishlistItem).join(",\n")}
    );
    INSERT INTO "user" VALUES ('owner', 'Owner'), ('recipient', 'Recipient'),
      ('bystander', 'Bystander'), ('newcomer', 'Newcomer');
    INSERT INTO swap_group VALUES
      (1, '2026-01-01', '2026-01-01', 'owner', 'Current group', '', 1, 'current', 0),
      (2, '2026-01-01', '2026-01-01', 'owner', 'Other group', '', 1, 'other', 0);
    INSERT INTO swap_group_member VALUES
      (1, '2026-01-01', 1, 'owner', 'Owner message'),
      (2, '2026-01-01', 2, 'recipient', 'Private other-group message'),
      (3, '2026-01-01', 1, 'recipient', 'Original message'),
      (4, '2026-01-01', 1, 'bystander', 'Bystander message');
    INSERT INTO swap_group_match VALUES
      (1, '2026-01-01', '2026-01-01', 1, 'owner', 'recipient'),
      (2, '2026-01-01', '2026-01-01', 1, 'recipient', 'bystander'),
      (3, '2026-01-01', '2026-01-01', 1, 'bystander', 'owner');
  `);

  const db = drizzle(async (query, params, method) => {
    // SQLite requires defaulted columns to be omitted from these single-row inserts.
    const sql = query
      .replace(/\$\d+/g, "?")
      // Lock behavior is covered by the PostgreSQL concurrency tests.
      .replace(/ for update(?: of "[^"]+")?$/, "")
      .replace(
        /^(insert into [^(]+)\(([^)]+)\) values \(([^)]+)\)/,
        (_, prefix: string, columns: string, values: string) => {
          const entries = columns.split(",").map((column, index) => ({
            column: column.trim(),
            value: values.split(",")[index].trim(),
          }));
          const supplied = entries.filter(({ value }) => value !== "default");
          return `${prefix}(${supplied.map(({ column }) => column).join(", ")}) values (${supplied.map(({ value }) => value).join(", ")})`;
        },
      );
    const statement = sqlite.prepare(sql);
    statement.setReturnArrays(true);
    const columns = statement.columns();
    const values = params.map((value) => (typeof value === "boolean" ? Number(value) : value));
    const rows = statement.all(...values) as unknown as unknown[][];
    if (method === "execute") {
      return {
        rows: rows.map((row) =>
          Object.fromEntries(columns.map((column, index) => [column.name, row[index]])),
        ),
      };
    }
    return {
      rows: rows.map((row) =>
        row.map((value, index) => {
          const name = columns[index].name;
          if (name === "closed" && value !== null) return Boolean(value);
          // Match PostgreSQL's timestamp-without-time-zone output for updated values.
          if ((name === "created_at" || name === "updated_at") && typeof value === "string") {
            return value.replace(/Z$/, "");
          }
          return value;
        }),
      ),
    };
  });
  db.transaction = async (callback) => {
    sqlite.exec("BEGIN");
    try {
      const result = await callback(
        new PgProxyTransaction(new PgDialect(), db._.session, undefined),
      );
      sqlite.exec("COMMIT");
      return result;
    } catch (error) {
      sqlite.exec("ROLLBACK");
      throw error;
    }
  };

  function loadModule<T>(path: string): T {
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
        default:
          throw new Error(`Unexpected test import: ${name}`);
      }
    };
    runInNewContext(code, {
      module,
      exports: module.exports,
      require,
      Response,
      Date,
      Set,
      Buffer,
    });
    return module.exports as T;
  }

  const route = loadModule<{ POST: Handler; PATCH: Handler; DELETE: Handler }>(
    "../src/routes/api/group/[code]/user/+server.ts",
  );
  const createRoute = loadModule<{ POST: Handler }>("../src/routes/api/group/+server.ts");
  const postRoute = loadModule<{ GET: Handler; POST: Handler; PATCH: Handler; DELETE: Handler }>(
    "../src/routes/api/group/[code]/post/+server.ts",
  );
  const { load } = loadModule<{ load: Load }>("../src/routes/g/[code]/+page.server.ts");
  const event = (userId: string, body: unknown = {}, code = "current"): Event => ({
    locals: { user: { id: userId }, session: {} },
    params: { code },
    request: { json: async () => body },
    url: new URL(`http://localhost/api/group/${code}/post`),
  });
  const otherMessage = () =>
    sqlite
      .prepare("SELECT message FROM swap_group_member WHERE group_id=2 AND user_id='recipient'")
      .get()?.message;
  return { route, createRoute, postRoute, load, event, otherMessage, sqlite };
}

function assertPrivateMemberList(members: Member[]) {
  for (const member of members) {
    assert.deepEqual(Object.keys(member).sort(), ["id", "name"]);
  }
}

function seedPosts(sqlite: DatabaseSync, count: number) {
  const insert = sqlite.prepare(`INSERT INTO swap_group_post
    (id, group_id, user_id, message, created_at, updated_at) VALUES (?, 1, 'recipient', ?, ?, ?)`);
  for (let id = 1; id <= count; id++) {
    const createdAt = `2026-01-01T00:00:00.${String(id).padStart(6, "0")}`;
    insert.run(id, `Post ${id}`, createdAt, createdAt);
  }
}

test("the loader and GET share 20-post pages with correct exhaustion boundaries", async (t) => {
  for (const count of [0, 3, 20, 21, 40, 45]) {
    await t.test(`${count} posts`, async (t) => {
      const { load, postRoute, event, sqlite } = fixture(t);
      seedPosts(sqlite, count);
      const { joined } = await load(event("bystander"));
      const response = await postRoute.GET(event("bystander"));
      assert.equal(response.headers.get("cache-control"), "private, no-store");
      let page = await response.json();
      assert.deepEqual(
        page,
        JSON.parse(
          JSON.stringify({
            posts: joined.posts,
            nextCursor: joined.nextCursor,
          }),
        ),
      );
      assert.equal(page.posts.length, Math.min(count, 20));
      assert.equal(page.nextCursor !== null, count > 20);
      if (page.posts.length) {
        assert.deepEqual(Object.keys(page.posts[0]).sort(), [
          "createdAt",
          "id",
          "message",
          "name",
          "updatedAt",
          "userId",
        ]);
      }

      const ids: number[] = page.posts.map((post: Post) => post.id);
      while (page.nextCursor !== null) {
        const request = event("bystander");
        request.url.searchParams.set("cursor", page.nextCursor);
        page = await (await postRoute.GET(request)).json();
        assert.ok(page.posts.length <= 20);
        ids.push(...page.posts.map((post: Post) => post.id));
        assert.ok(ids.length <= count, "pagination must terminate without repeating posts");
      }
      assert.deepEqual(
        ids,
        Array.from({ length: count }, (_, i) => count - i),
      );
    });
  }
});

test("post cursors sort matching timestamps by ID while prioritizing creation time", async (t) => {
  const { postRoute, event, sqlite } = fixture(t);
  seedPosts(sqlite, 45);
  sqlite.exec(`UPDATE swap_group_post SET created_at = '2026-01-01T00:00:00.123456';
    UPDATE swap_group_post SET created_at = '2026-01-02T00:00:00.000000' WHERE id = 1`);
  const request = event("recipient");
  const ids: number[] = [];
  for (let batch = 0; batch < 3; batch++) {
    const page = await (await postRoute.GET(request)).json();
    ids.push(...page.posts.map((post: Post) => post.id));
    if (batch < 2) request.url.searchParams.set("cursor", page.nextCursor);
    else assert.equal(page.nextCursor, null);
  }
  assert.deepEqual(ids, [1, ...Array.from({ length: 44 }, (_, i) => 45 - i)]);
});

test("post cursors survive boundary deletion, skip newer inserts, and ignore edit times", async (t) => {
  const { postRoute, event, sqlite } = fixture(t);
  seedPosts(sqlite, 45);
  const first = await (await postRoute.GET(event("recipient"))).json();
  const boundary = first.posts.at(-1).id;
  sqlite.prepare("DELETE FROM swap_group_post WHERE id IN (?, 10)").run(boundary);
  sqlite.exec(`INSERT INTO swap_group_post (id, group_id, user_id, message, created_at)
    VALUES (100, 1, 'recipient', 'New post', '2026-01-02T00:00:00.000000');
    UPDATE swap_group_post SET message = 'Edited post', updated_at = '2099-01-01' WHERE id = 25`);

  const request = event("recipient");
  request.url.searchParams.set("cursor", first.nextCursor);
  const second = await (await postRoute.GET(request)).json();
  assert.equal(second.posts[0].id, 25);
  assert.equal(second.posts[0].message, "Edited post");
  request.url.searchParams.set("cursor", second.nextCursor);
  const third = await (await postRoute.GET(request)).json();
  assert.equal(third.nextCursor, null);
  assert.deepEqual(
    [...second.posts, ...third.posts].map((post: Post) => post.id),
    Array.from({ length: 25 }, (_, i) => 25 - i).filter((id) => id !== 10),
  );
  assert.equal((await (await postRoute.GET(event("recipient"))).json()).posts[0].id, 100);
});

test("post GET enforces owner or member access on every page and keeps public loads private", async (t) => {
  const { postRoute, load, event, sqlite } = fixture(t);
  seedPosts(sqlite, 21);
  const first = await (await postRoute.GET(event("recipient"))).json();
  for (const locals of [{}, { user: { id: "recipient" } }, { session: {} }]) {
    await assert.rejects(postRoute.GET({ ...event("recipient"), locals }), { status: 401 });
  }
  for (const request of [
    event("newcomer"),
    event("recipient", {}, "missing"),
    event("bystander", {}, "other"),
  ]) {
    await assert.rejects(postRoute.GET(request), { status: 403 });
  }
  assert.equal("joined" in (await load({ ...event("recipient"), locals: {} })), false);
  assert.equal("joined" in (await load(event("newcomer"))), false);
  sqlite.exec("DELETE FROM swap_group_member WHERE group_id = 1 AND user_id = 'recipient'");
  const removed = event("recipient");
  removed.url.searchParams.set("cursor", first.nextCursor);
  await assert.rejects(postRoute.GET(removed), { status: 403 });
  sqlite.exec("DELETE FROM swap_group_member WHERE group_id = 1 AND user_id = 'owner'");
  assert.equal((await (await postRoute.GET(event("owner"))).json()).posts.length, 20);
});

test("post GET preserves group isolation, archived reads, and deleted authors", async (t) => {
  const { postRoute, event, sqlite } = fixture(t);
  seedPosts(sqlite, 21);
  sqlite.exec(`INSERT INTO swap_group_post (id, group_id, user_id, message)
    VALUES (100, 2, 'owner', 'Private other-group post');
    UPDATE swap_group SET owner_id = NULL WHERE id = 1;
    DELETE FROM "user" WHERE id = 'recipient'`);
  const first = await (await postRoute.GET(event("bystander"))).json();
  assert.equal(first.posts.length, 20);
  assert.ok(first.posts.every((post: Post) => post.name === null && post.id !== 100));
  const request = event("bystander");
  request.url.searchParams.set("cursor", first.nextCursor);
  assert.deepEqual(
    (await (await postRoute.GET(request)).json()).posts.map((post: Post) => post.id),
    [1],
  );
  const other = event("owner", {}, "other");
  other.url.searchParams.set("cursor", first.nextCursor);
  await assert.rejects(postRoute.GET(other), { status: 400 });
});

test("post GET rejects malformed cursors before querying posts", async (t) => {
  const { postRoute, event } = fixture(t);
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const valid = { groupId: 1, id: 1, createdAt: "2026-01-01T00:00:00.123456" };
  for (const cursor of [
    "",
    "!",
    "x".repeat(257),
    Buffer.from("{").toString("base64url"),
    encode(null),
    encode([]),
    encode({}),
    encode({ ...valid, groupId: 2 }),
    encode({ ...valid, id: "1" }),
    encode({ ...valid, id: 0 }),
    encode({ ...valid, id: -1 }),
    encode({ ...valid, id: 1.5 }),
    encode({ ...valid, id: 2147483648 }),
    encode({ ...valid, extra: true }),
    ...[
      "not a date",
      "0000-01-01T00:00:00.123456",
      "2026-02-30T00:00:00.123456",
      "2026-01-01T00:00:00.123Z",
      "2026-01-01T25:00:00.123456",
    ].map((createdAt) => encode({ ...valid, createdAt })),
  ]) {
    const request = event("recipient");
    request.url.searchParams.set("cursor", cursor);
    await assert.rejects(postRoute.GET(request), { status: 400 }, cursor);
  }
});

test("group loader returns an empty wishlist when the member has no items", async (t) => {
  const { load, event } = fixture(t);

  const { joined } = await load(event("bystander"));

  assert.deepEqual(joined.self.wishlist, []);
});

test("group loader scopes wishlists by member and group and orders recently updated items first", async (t) => {
  const { load, event, sqlite } = fixture(t);
  sqlite.exec(`
    INSERT INTO swap_group_wishlist_item (id, member_id, name, url, notes, updated_at) VALUES
      (1, 2, 'Other group item', NULL, NULL, '2026-01-03 00:00:00'),
      (2, 3, 'Scarf', NULL, NULL, '2026-01-01 00:00:00'),
      (3, 1, 'Another member item', NULL, NULL, '2026-01-03 00:00:00'),
      (4, 3, 'Book', 'https://example.com/book', 'Paperback', '2026-01-02 00:00:00'),
      (5, 3, 'Game', NULL, NULL, '2026-01-02 00:00:00');
  `);

  const { joined } = await load(event("recipient"));

  assert.deepEqual(joined.self.wishlist, [
    {
      id: 4,
      name: "Book",
      url: "https://example.com/book",
      notes: "Paperback",
      updatedAt: new Date("2026-01-02T00:00:00Z"),
    },
    {
      id: 5,
      name: "Game",
      url: null,
      notes: null,
      updatedAt: new Date("2026-01-02T00:00:00Z"),
    },
    {
      id: 2,
      name: "Scarf",
      url: null,
      notes: null,
      updatedAt: new Date("2026-01-01T00:00:00Z"),
    },
  ]);
});

test("recipient messages stay in their group after leaving and rejoining", async (t) => {
  const { route, load, event } = fixture(t);
  await route.DELETE(event("recipient", { userId: "recipient" }));
  await route.POST(event("recipient"));
  await route.PATCH(event("recipient", { message: "New message" }));

  const { joined } = await load(event("owner"));
  assert.equal(joined.match?.message, "New message");
  assertPrivateMemberList(joined.members);
  const author = await load(event("recipient"));
  assert.equal(author.joined.self.message, "New message");
});

test("a recipient who left cannot supply a message from another group", async (t) => {
  const { route, load, event } = fixture(t);
  await route.DELETE(event("recipient", { userId: "recipient" }));

  const { joined } = await load(event("owner"));
  assert.equal(joined.match, null);
});

test("saving a message after leaving rejects the stale save", async (t) => {
  const { route, event, otherMessage } = fixture(t);
  await route.DELETE(event("recipient", { userId: "recipient" }));

  await assert.rejects(route.PATCH(event("recipient", { message: "Lost message" })), {
    status: 403,
  });
  assert.equal(otherMessage(), "Private other-group message");
});

test("current members can save private messages without changing other groups", async (t) => {
  const { route, load, event, otherMessage } = fixture(t);
  const response = await route.PATCH(event("recipient", { message: "Private message" }));

  assert.equal(response.status, 201);
  const { joined } = await load(event("recipient"));
  assert.equal(joined.self.message, "Private message");
  assertPrivateMemberList(joined.members);
  const gifter = await load(event("owner"));
  assert.equal(gifter.joined.match?.message, "Private message");
  assert.equal(otherMessage(), "Private other-group message");
});

test("members who are not the gifter cannot read another member's message", async (t) => {
  const { load, event } = fixture(t);
  const data = await load(event("bystander"));

  assert.equal(data.joined.self.message, "Bystander message");
  assert.equal(data.joined.match?.message, "Owner message");
  assertPrivateMemberList(data.joined.members);
  assert.ok(!JSON.stringify(data).includes("Original message"));
  assert.ok(!JSON.stringify(data).includes("Private other-group message"));
});

test("legacy public visibility flags do not expose messages", async (t) => {
  const { load, event, sqlite } = fixture(t);
  sqlite.exec("ALTER TABLE swap_group_member ADD COLUMN hidden_message INTEGER NOT NULL DEFAULT 0");

  const bystander = await load(event("bystander"));
  assertPrivateMemberList(bystander.joined.members);
  assert.ok(!JSON.stringify(bystander).includes("Original message"));
  const author = await load(event("recipient"));
  assert.equal(author.joined.self.message, "Original message");
  const gifter = await load(event("owner"));
  assert.equal(gifter.joined.match?.message, "Original message");
});

test("sending hidden:false cannot make a message public", async (t) => {
  const { route, load, event } = fixture(t);
  const response = await route.PATCH(
    event("recipient", { message: "Still private", hidden: false }),
  );

  assert.equal(response.status, 201);
  const bystander = await load(event("bystander"));
  assertPrivateMemberList(bystander.joined.members);
  assert.ok(!JSON.stringify(bystander).includes("Still private"));
  const author = await load(event("recipient"));
  assert.equal(author.joined.self.message, "Still private");
  const gifter = await load(event("owner"));
  assert.equal(gifter.joined.match?.message, "Still private");
});

test("creating a group creates its owner's membership with an empty message", async (t) => {
  const { createRoute, load, event } = fixture(t);
  const response = await createRoute.POST(
    event("newcomer", { name: "New group", description: "Description", pattern: 1 }),
  );

  assert.equal(response.status, 201);
  const { code } = await response.json();
  assert.match(code, /^[A-Za-z0-9]{7}$/);
  const { joined } = await load(event("newcomer", {}, code));
  assert.equal(joined.self.id, "newcomer");
  assert.equal(joined.self.message, "");
  assert.equal(joined.members.length, 1);
  assertPrivateMemberList(joined.members);
});

test("joining a group creates an empty message and repeated joins preserve it", async (t) => {
  const { route, load, event } = fixture(t);
  const response = await route.POST(event("newcomer"));

  assert.equal(response.status, 201);
  const first = await load(event("newcomer"));
  assert.equal(first.joined.self.message, "");
  await route.PATCH(event("newcomer", { message: "My message" }));
  const repeated = await route.POST(event("newcomer"));
  assert.equal(repeated.status, 201);
  const second = await load(event("newcomer"));
  assert.equal(second.joined.self.message, "My message");
  assert.equal(second.joined.members.filter((member) => member.id === "newcomer").length, 1);
  assertPrivateMemberList(second.joined.members);
});

test("post mutations return the saved post for immediate feed updates", async (t) => {
  const { postRoute, event } = fixture(t);
  const create = event("recipient", { message: "  New post  ", userId: "owner" });
  create.locals.user = { id: "recipient", name: "Recipient" };
  const response = await postRoute.POST(create);
  assert.equal(response.status, 201);
  const created = await response.json();
  assert.deepEqual(Object.keys(created).sort(), [
    "createdAt",
    "id",
    "message",
    "name",
    "updatedAt",
    "userId",
  ]);
  assert.equal(created.message, "New post");
  assert.equal(created.name, "Recipient");
  assert.equal(created.userId, "recipient");
  assert.ok(Number.isFinite(Date.parse(created.createdAt)));

  const update = event("recipient", { id: created.id, message: "  Edited post  " });
  update.locals.user = create.locals.user;
  const updated = await (await postRoute.PATCH(update)).json();
  assert.equal(updated.id, created.id);
  assert.equal(updated.createdAt, created.createdAt);
  assert.equal(updated.message, "Edited post");
  assert.equal(updated.name, "Recipient");
  assert.ok(Date.parse(updated.updatedAt) >= Date.parse(created.updatedAt));
});

test("members can create, edit, and delete only their own posts in the requested group", async (t) => {
  const { postRoute, load, event } = fixture(t);
  assert.equal(
    (await postRoute.POST(event("recipient", { message: "  Group announcement  " }))).status,
    201,
  );
  await postRoute.POST(event("recipient", { message: "Other group post" }, "other"));
  const post = (await load(event("owner"))).joined.posts[0];
  assert.equal(post.name, "Recipient");
  assert.equal(post.message, "Group announcement");

  await assert.rejects(postRoute.PATCH(event("bystander", { id: post.id, message: "Not mine" })), {
    status: 404,
  });
  await assert.rejects(postRoute.DELETE(event("bystander", { id: post.id })), { status: 403 });
  await assert.rejects(
    postRoute.PATCH(event("recipient", { id: post.id, message: "Wrong group" }, "other")),
    { status: 404 },
  );
  await assert.rejects(postRoute.DELETE(event("recipient", { id: post.id }, "other")), {
    status: 404,
  });

  assert.equal(
    (await postRoute.PATCH(event("recipient", { id: post.id, message: "  Updated post  " })))
      .status,
    200,
  );
  assert.equal((await load(event("owner"))).joined.posts[0].message, "Updated post");
  assert.equal((await postRoute.DELETE(event("recipient", { id: post.id }))).status, 200);
  assert.equal((await load(event("owner"))).joined.posts.length, 0);
  assert.equal(
    (await load(event("owner", {}, "other"))).joined.posts[0].message,
    "Other group post",
  );
});

test("leaving or being removed preserves posts but blocks all post mutations until rejoining", async (t) => {
  for (const actor of ["recipient", "owner"]) {
    await t.test(actor === "recipient" ? "leaving" : "being removed", async (t) => {
      const { route, postRoute, load, event } = fixture(t);
      await postRoute.POST(event("recipient", { message: "Keep this post" }));
      const post = (await load(event("owner"))).joined.posts[0];
      await route.DELETE(event(actor, { userId: "recipient" }));

      await assert.rejects(postRoute.POST(event("recipient", { message: "New post" })), {
        status: 403,
      });
      await assert.rejects(
        postRoute.PATCH(event("recipient", { id: post.id, message: "Changed after leaving" })),
        { status: 403 },
      );
      await assert.rejects(postRoute.DELETE(event("recipient", { id: post.id })), { status: 403 });
      assert.equal((await load(event("owner"))).joined.posts[0].message, "Keep this post");
      await route.POST(event("recipient"));
      assert.equal((await postRoute.DELETE(event("recipient", { id: post.id }))).status, 200);
    });
  }
});

test("deleting an author preserves their posts and loads them without an author name", async (t) => {
  const { postRoute, load, event, sqlite } = fixture(t);
  await postRoute.POST(event("recipient", { message: "Keep current group post" }));
  await postRoute.POST(event("recipient", { message: "Keep other group post" }, "other"));

  sqlite.prepare('DELETE FROM "user" WHERE id = ?').run("recipient");
  assert.equal(
    sqlite
      .prepare("SELECT count(*) AS count FROM swap_group_member WHERE user_id = ?")
      .get("recipient")?.count,
    0,
  );
  assert.equal(sqlite.prepare("SELECT count(*) AS count FROM swap_group_post").get()?.count, 2);
  for (const [code, message] of [
    ["current", "Keep current group post"],
    ["other", "Keep other group post"],
  ]) {
    const { posts } = (await load(event("owner", {}, code))).joined;
    assert.equal(posts.length, 1);
    assert.equal(posts[0].message, message);
    assert.equal(posts[0].name, null);
  }
  await assert.rejects(postRoute.DELETE(event("owner", { id: 1 })), { status: 403 });
});

test("deleting an owner clears ownership while preserving groups, members, and posts", async (t) => {
  const { postRoute, load, event, sqlite } = fixture(t);
  await postRoute.POST(event("owner", { message: "Owner post" }));
  await postRoute.POST(event("recipient", { message: "Member post" }));

  sqlite.prepare('DELETE FROM "user" WHERE id = ?').run("owner");

  const groups = sqlite.prepare("SELECT id, owner_id FROM swap_group ORDER BY id").all();
  assert.deepEqual(
    groups.map((group) => [group.id, group.owner_id]),
    [
      [1, null],
      [2, null],
    ],
  );
  const { joined } = await load(event("recipient"));
  assert.deepEqual(joined.members.map((member) => member.id).sort(), ["bystander", "recipient"]);
  assert.deepEqual(joined.posts.map((post) => post.message).sort(), ["Member post", "Owner post"]);
  assert.equal(joined.posts.find((post) => post.message === "Owner post")?.name, null);
});

test("deleting a group still deletes its posts without affecting other groups", async (t) => {
  const { postRoute, load, event, sqlite } = fixture(t);
  await postRoute.POST(event("recipient", { message: "Current group post" }));
  await postRoute.POST(event("recipient", { message: "Other group post" }, "other"));

  sqlite.prepare("DELETE FROM swap_group WHERE id = ?").run(1);
  assert.equal(sqlite.prepare("SELECT count(*) AS count FROM swap_group_post").get()?.count, 1);
  assert.equal(
    (await load(event("owner", {}, "other"))).joined.posts[0].message,
    "Other group post",
  );
});

test("post endpoints reject unauthenticated requests and invalid bodies", async (t) => {
  const { postRoute, event } = fixture(t);
  for (const method of ["POST", "PATCH", "DELETE"] as const) {
    await assert.rejects(postRoute[method]({ ...event("recipient"), locals: {} }), { status: 401 });
    await assert.rejects(
      postRoute[method]({
        ...event("recipient"),
        request: {
          json: async () => {
            throw new SyntaxError("Invalid JSON");
          },
        },
      }),
      { status: 400 },
    );
    for (const body of [null, [], {}, { id: "1", message: 123 }]) {
      await assert.rejects(postRoute[method](event("recipient", body)), { status: 400 });
    }
  }
  for (const method of ["POST", "PATCH"] as const) {
    for (const message of ["", "   ", "x".repeat(251), null, 123]) {
      await assert.rejects(postRoute[method](event("recipient", { id: 1, message })), {
        status: 400,
      });
    }
  }
  for (const method of ["PATCH", "DELETE"] as const) {
    for (const id of [0, -1, 1.5, "1", 2147483648]) {
      await assert.rejects(
        postRoute[method](event("recipient", { id, message: "Valid message" })),
        {
          status: 400,
        },
      );
    }
  }
});
