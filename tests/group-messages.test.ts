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
import * as groupValidation from "../src/lib/server/group-validation.ts";

type Member = { id: string; name: string };
type MessageMember = Member & { message: string };
type Post = { id: number; name: string | null; message: string; editedAt: Date | null };
type WishlistItem = Pick<
  typeof schema.swapGroupWishlistItem.$inferSelect,
  "id" | "name" | "url" | "notes" | "updatedAt"
>;
type Event = {
  locals: { user?: { id: string }; session?: object };
  params: { code: string };
  request: { json: () => Promise<unknown> };
};
type Handler = (event: Event) => Promise<Response>;
type Load = (event: Event) => Promise<{
  joined: {
    self: MessageMember & { wishlist: WishlistItem[] };
    members: Member[];
    match: MessageMember | null;
    posts: Post[];
    isOwner: boolean;
    restrictions: Set<string> | null;
  };
}>;

function fixture(t: TestContext) {
  const sqlite = new DatabaseSync(":memory:");
  t.after(() => sqlite.close());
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
      edited_at TEXT,
      group_id INTEGER NOT NULL,
      user_id TEXT NOT NULL,
      message TEXT NOT NULL,
      pinned INTEGER DEFAULT 0,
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
          // PostgreSQL returns timestamp text without an ISO timezone suffix.
          if (columns[index].name.endsWith("_at") && typeof value === "string") {
            return value.replace(/Z$/, "");
          }
          return columns[index].name === "closed" && value !== null ? Boolean(value) : value;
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
        case "@sveltejs/kit":
          return { error };
        case "drizzle-orm":
          return operators;
        case "zod":
          return z;
        case "#lib/server/group-validation.js":
          return groupValidation;
        default:
          throw new Error(`Unexpected test import: ${name}`);
      }
    };
    runInNewContext(code, { module, exports: module.exports, require, Response, Date, Set });
    return module.exports as T;
  }

  const route = loadModule<{ POST: Handler; PATCH: Handler; DELETE: Handler }>(
    "../src/routes/api/group/[code]/user/+server.ts",
  );
  const createRoute = loadModule<{ POST: Handler }>("../src/routes/api/group/+server.ts");
  const postRoute = loadModule<{ POST: Handler; PATCH: Handler; DELETE: Handler }>(
    "../src/routes/api/group/[code]/post/+server.ts",
  );
  const groupRoute = loadModule<{ PATCH: Handler }>("../src/routes/api/group/[code]/+server.ts");
  const restrictionRoute = loadModule<{ PUT: Handler }>(
    "../src/routes/api/group/[code]/restriction/+server.ts",
  );
  const { load } = loadModule<{ load: Load }>("../src/routes/g/[code]/+page.server.ts");
  const event = (userId: string, body: unknown = {}, code = "current"): Event => ({
    locals: { user: { id: userId }, session: {} },
    params: { code },
    request: { json: async () => body },
  });
  const otherMessage = () =>
    sqlite
      .prepare("SELECT message FROM swap_group_member WHERE group_id=2 AND user_id='recipient'")
      .get()?.message;
  return {
    route,
    createRoute,
    postRoute,
    groupRoute,
    restrictionRoute,
    load,
    event,
    otherMessage,
    sqlite,
  };
}

function assertPrivateMemberList(members: Member[]) {
  for (const member of members) {
    assert.deepEqual(Object.keys(member).sort(), ["id", "name"]);
  }
}

test("visitors and nonmembers receive only public invitation details", async (t) => {
  const { load, event } = fixture(t);

  for (const locals of [{}, { user: { id: "owner" } }, event("newcomer").locals]) {
    const data = await load({ ...event("owner"), locals });

    assert.deepEqual(
      { ...data },
      {
        name: "Current group",
        description: "",
        code: "current",
        closed: false,
        pattern: 1,
        archived: false,
      },
    );
  }
});

test("group creation and editing reject malformed JSON and incorrectly typed fields", async (t) => {
  const { createRoute, groupRoute, event } = fixture(t);
  const valid = { name: "Group", description: "Description", pattern: 1 };
  for (const handler of [createRoute.POST, groupRoute.PATCH]) {
    for (const body of [
      null,
      [],
      {},
      { ...valid, name: 42 },
      { ...valid, name: " " },
      { ...valid, description: [] },
      { ...valid, description: "x".repeat(251) },
      { ...valid, pattern: 1.5 },
      { ...valid, pattern: "1" },
      { ...valid, pattern: 7 },
    ]) {
      await assert.rejects(handler(event("owner", body)), { status: 400 });
    }
    await assert.rejects(
      handler({
        ...event("owner"),
        request: {
          json: async () => {
            throw new SyntaxError("Invalid JSON");
          },
        },
      }),
      { status: 400 },
    );
  }
});

test("member message and removal APIs reject missing and incorrectly typed fields", async (t) => {
  const { route, event } = fixture(t);
  for (const body of [
    null,
    {},
    { message: null },
    { message: 123 },
    { message: [] },
    { message: "x".repeat(251) },
  ]) {
    await assert.rejects(route.PATCH(event("owner", body)), { status: 400 });
  }
  for (const body of [null, {}, { userId: 123 }, { userId: [] }]) {
    await assert.rejects(route.DELETE(event("owner", body)), { status: 400 });
  }
});

test("invalid restriction saves leave the existing restrictions intact", async (t) => {
  const { restrictionRoute, load, event, sqlite } = fixture(t);
  sqlite.exec(
    "INSERT INTO swap_group_restriction (id, group_id, sender_id, recipient_id) VALUES (1, 1, 'owner', 'recipient')",
  );
  for (const body of [
    null,
    {},
    { senderId: "owner", restrictions: [123] },
    { senderId: "owner", restrictions: ["owner->"] },
    { senderId: "owner", restrictions: ["owner->newcomer"] },
    { senderId: "newcomer", restrictions: [] },
  ]) {
    await assert.rejects(restrictionRoute.PUT(event("owner", body)), { status: 400 });
    assert.deepEqual(Array.from((await load(event("owner"))).joined.restrictions ?? []), [
      "owner->recipient",
    ]);
  }
});

test("missing groups return 404 for visitors and members", async (t) => {
  const { load, event } = fixture(t);

  for (const locals of [{}, event("owner").locals]) {
    await assert.rejects(load({ ...event("owner", {}, "missing"), locals }), { status: 404 });
  }
});

test("only the owner receives the requested group's restrictions, including their own", async (t) => {
  const { load, event, sqlite } = fixture(t);
  sqlite.exec(`
    INSERT INTO swap_group_restriction (id, group_id, sender_id, recipient_id) VALUES
      (1, 1, 'owner', 'recipient'), (2, 2, 'owner', 'bystander');
  `);

  const owner = (await load(event("owner"))).joined;
  assert.equal(owner.isOwner, true);
  assert.deepEqual(Array.from(owner.restrictions ?? []), ["owner->recipient"]);

  const member = (await load(event("recipient"))).joined;
  assert.equal(member.isOwner, false);
  assert.equal(member.restrictions, null);
});

test("closed and archived groups reject new members", async (t) => {
  for (const state of ["closed", "archived"]) {
    await t.test(state, async (t) => {
      const { route, load, event, sqlite } = fixture(t);
      sqlite.exec(
        state === "closed"
          ? "UPDATE swap_group SET closed = 1 WHERE id = 1"
          : "UPDATE swap_group SET owner_id = NULL WHERE id = 1",
      );

      await assert.rejects(route.POST(event("newcomer")), { status: 403 });
      const { joined } = await load(event("recipient"));
      assert.ok(!joined.members.some((member) => member.id === "newcomer"));
    });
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

test("owners can pin and unpin any post without changing its message", async (t) => {
  const { postRoute, event, sqlite } = fixture(t);
  await postRoute.POST(event("recipient", { message: "Member post" }));
  await postRoute.POST(event("owner", { message: "Owner post" }));

  for (const id of [1, 2]) {
    const original = sqlite.prepare("SELECT message FROM swap_group_post WHERE id = ?").get(id);
    for (const pinned of [true, false]) {
      assert.equal((await postRoute.PATCH(event("owner", { id, pinned }))).status, 200);
      const post = sqlite
        .prepare("SELECT message, pinned FROM swap_group_post WHERE id = ?")
        .get(id);
      assert.equal(post?.message, original?.message);
      assert.equal(post?.pinned, Number(pinned));
    }
  }
});

test("message edits preserve pins and cannot change another author's message", async (t) => {
  const { postRoute, event, sqlite } = fixture(t);
  await postRoute.POST(event("recipient", { message: "Member post" }));
  sqlite.exec("UPDATE swap_group_post SET pinned = 1 WHERE id = 1");

  assert.equal(
    (await postRoute.PATCH(event("recipient", { id: 1, message: "  Updated post  " }))).status,
    200,
  );
  for (const body of [
    { id: 1, message: "Owner edit" },
    { id: 1, message: "Owner edit", pinned: false },
  ]) {
    await assert.rejects(postRoute.PATCH(event("owner", body)), { status: 404 });
  }
  const post = sqlite.prepare("SELECT message, pinned FROM swap_group_post WHERE id = 1").get();
  assert.equal(post?.message, "Updated post");
  assert.equal(post?.pinned, 1);

  await postRoute.POST(event("owner", { message: "Owner post" }));
  assert.equal(
    (await postRoute.PATCH(event("owner", { id: 2, message: "Owner edit", pinned: true }))).status,
    200,
  );
  const ownPost = sqlite.prepare("SELECT message, pinned FROM swap_group_post WHERE id = 2").get();
  assert.equal(ownPost?.message, "Owner edit");
  assert.equal(ownPost?.pinned, 1);
});

test("only message changes set the post's edit timestamp", async (t) => {
  const { postRoute, load, event, sqlite } = fixture(t);
  await postRoute.POST(event("recipient", { message: "Member post" }));
  const readPost = async () => (await load(event("owner"))).joined.posts[0];
  assert.equal((await readPost()).editedAt, null);

  for (const pinned of [true, false]) {
    await postRoute.PATCH(event("owner", { id: 1, pinned }));
    assert.equal((await readPost()).editedAt, null);
  }
  await postRoute.PATCH(event("recipient", { id: 1, message: "  Member post  " }));
  assert.equal((await readPost()).editedAt, null);

  const before = Date.now();
  await postRoute.PATCH(event("recipient", { id: 1, message: "Changed message" }));
  const edited = (await readPost()).editedAt;
  assert.ok(edited instanceof Date);
  assert.ok(edited.getTime() >= before && edited.getTime() <= Date.now());

  // A distinct prior edit date makes an accidental timestamp update detectable.
  const previousEdit = "2026-01-01 12:00:00";
  sqlite.prepare("UPDATE swap_group_post SET edited_at = ? WHERE id = 1").run(previousEdit);
  for (const pinned of [true, false]) {
    await postRoute.PATCH(event("owner", { id: 1, pinned }));
    assert.equal((await readPost()).editedAt?.toISOString(), "2026-01-01T12:00:00.000Z");
  }
  await postRoute.PATCH(event("recipient", { id: 1, message: "  Changed message  " }));
  assert.equal((await readPost()).editedAt?.toISOString(), "2026-01-01T12:00:00.000Z");
  await postRoute.PATCH(event("recipient", { id: 1, message: "Another edit" }));
  assert.ok(((await readPost()).editedAt?.getTime() ?? 0) >= before);
});

test("non-owners cannot pin or unpin posts, including during message edits", async (t) => {
  const { postRoute, event, sqlite } = fixture(t);
  await postRoute.POST(event("recipient", { message: "Member post" }));

  for (const pinned of [true, false]) {
    sqlite.prepare("UPDATE swap_group_post SET pinned = ? WHERE id = 1").run(Number(!pinned));
    for (const actor of ["recipient", "bystander"]) {
      for (const body of [
        { id: 1, pinned },
        { id: 1, pinned, message: "Unauthorized edit" },
      ]) {
        await assert.rejects(postRoute.PATCH(event(actor, body)), { status: 403 });
      }
    }
    const post = sqlite.prepare("SELECT message, pinned FROM swap_group_post WHERE id = 1").get();
    assert.equal(post?.message, "Member post");
    assert.equal(post?.pinned, Number(!pinned));
  }
});

test("pin updates require membership, a writable group, and a post in that group", async (t) => {
  const { postRoute, event, sqlite } = fixture(t);
  await postRoute.POST(event("recipient", { message: "Member post" }));
  sqlite.exec(`INSERT INTO swap_group_member (group_id, user_id, message) VALUES (2, 'owner', '')`);
  await assert.rejects(postRoute.PATCH(event("owner", { id: 1, pinned: true }, "other")), {
    status: 404,
  });
  await assert.rejects(postRoute.PATCH(event("owner", { id: 999, pinned: true })), { status: 404 });
  await assert.rejects(postRoute.PATCH(event("newcomer", { id: 1, pinned: true })), {
    status: 403,
  });
  sqlite.exec("UPDATE swap_group SET owner_id = NULL WHERE id = 1");
  await assert.rejects(postRoute.PATCH(event("owner", { id: 1, pinned: true })), { status: 403 });
  assert.equal(sqlite.prepare("SELECT pinned FROM swap_group_post WHERE id = 1").get()?.pinned, 0);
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

test("deleting an author preserves their posts for group owner moderation", async (t) => {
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
  assert.equal((await postRoute.DELETE(event("owner", { id: 1 }))).status, 200);
  assert.equal((await load(event("owner"))).joined.posts.length, 0);
  assert.equal((await load(event("owner", {}, "other"))).joined.posts.length, 1);
});

test("post deletion allows owners to moderate the group while retaining member and group boundaries", async (t) => {
  for (const [actor, author, allowed] of [
    ["owner", "recipient", true],
    ["owner", "owner", true],
    ["recipient", "recipient", true],
    ["bystander", "recipient", false],
    ["newcomer", "recipient", false],
  ] as const) {
    await t.test(`${actor} deleting ${author}'s post`, async (t) => {
      const { postRoute, load, event } = fixture(t);
      await postRoute.POST(event(author, { message: "A post to moderate" }));
      const post = (await load(event("owner"))).joined.posts[0];
      if (allowed) {
        assert.equal((await postRoute.DELETE(event(actor, { id: post.id }))).status, 200);
        assert.equal((await load(event("owner"))).joined.posts.length, 0);
      } else {
        await assert.rejects(postRoute.DELETE(event(actor, { id: post.id })), { status: 403 });
        assert.equal((await load(event("owner"))).joined.posts.length, 1);
      }
    });
  }

  const { postRoute, load, event, sqlite } = fixture(t);
  await postRoute.POST(event("recipient", { message: "Current group post" }));
  sqlite.exec("INSERT INTO swap_group_member (group_id, user_id, message) VALUES (2, 'owner', '')");
  await assert.rejects(postRoute.DELETE(event("owner", { id: 1 }, "other")), { status: 404 });
  assert.equal((await load(event("owner"))).joined.posts.length, 1);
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
    for (const message of ["", "   ", "x".repeat(501), null, 123]) {
      await assert.rejects(postRoute[method](event("recipient", { id: 1, message })), {
        status: 400,
      });
    }
  }
  for (const body of [
    { id: 1 },
    { id: 1, unrelated: true },
    { id: 1, pinned: null },
    { id: 1, pinned: "false" },
    { id: 1, pinned: 0 },
    { id: 1, message: "Valid message", pinned: null },
    { id: 1, message: null, pinned: true },
    { id: 1, message: "   ", pinned: true },
  ]) {
    await assert.rejects(postRoute.PATCH(event("owner", body)), { status: 400 });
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
