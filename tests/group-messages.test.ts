import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test, { type TestContext } from "node:test";
import { runInNewContext } from "node:vm";
import { error } from "@sveltejs/kit";
import * as operators from "drizzle-orm";
import { drizzle } from "drizzle-orm/pg-proxy";
import ts from "typescript";
import * as schema from "../src/lib/server/db/schema.ts";

type Member = { id: string; name: string };
type MessageMember = Member & { message: string };
type Event = {
  locals: { user: { id: string }; session: object };
  params: { code: string };
  request: { json: () => Promise<object> };
};
type Handler = (event: Event) => Promise<Response>;
type Load = (event: Event) => Promise<{
  joined: { self: MessageMember; members: Member[]; match: MessageMember | null };
}>;

function fixture(t: TestContext) {
  const sqlite = new DatabaseSync(":memory:");
  t.after(() => sqlite.close());
  // Exercise the routes' real Drizzle queries against disposable SQL data.
  sqlite.exec(`
    PRAGMA automatic_index=OFF;
    PRAGMA foreign_keys=ON;
    CREATE TABLE "user" (id TEXT PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE swap_group (id INTEGER PRIMARY KEY,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      owner_id TEXT NOT NULL REFERENCES "user"(id), name TEXT NOT NULL,
      description TEXT NOT NULL, banner INTEGER DEFAULT 1, code TEXT NOT NULL UNIQUE, closed INTEGER);
    CREATE TABLE swap_group_member (id INTEGER PRIMARY KEY,
      joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      group_id INTEGER NOT NULL REFERENCES swap_group(id),
      user_id TEXT NOT NULL REFERENCES "user"(id), message TEXT NOT NULL,
      UNIQUE(group_id, user_id));
    CREATE TABLE swap_group_match (id INTEGER PRIMARY KEY, created_at TEXT,
      updated_at TEXT, group_id INTEGER, sender_id TEXT, recipient_id TEXT);
    CREATE TABLE swap_group_restriction (id INTEGER PRIMARY KEY, created_at TEXT,
      updated_at TEXT, group_id INTEGER, sender_id TEXT, recipient_id TEXT);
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

  const db = drizzle(async (query, params) => {
    // SQLite requires defaulted columns to be omitted from these single-row inserts.
    const sql = query
      .replace(/\$\d+/g, "?")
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
    return {
      rows: rows.map((row) =>
        row.map((value, index) =>
          columns[index].name === "closed" && value !== null ? Boolean(value) : value,
        ),
      ),
    };
  });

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
  const { load } = loadModule<{ load: Load }>("../src/routes/g/[code]/+page.server.ts");
  const event = (userId: string, body: object = {}, code = "current"): Event => ({
    locals: { user: { id: userId }, session: {} },
    params: { code },
    request: { json: async () => body },
  });
  const otherMessage = () =>
    sqlite
      .prepare("SELECT message FROM swap_group_member WHERE group_id=2 AND user_id='recipient'")
      .get()?.message;
  return { route, createRoute, load, event, otherMessage, sqlite };
}

function assertPrivateMemberList(members: Member[]) {
  for (const member of members) {
    assert.deepEqual(Object.keys(member).sort(), ["id", "name"]);
  }
}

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
