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

type Member = { id: string; message: string; hiddenMessage: boolean };
type Event = {
  locals: { user: { id: string }; session: object };
  params: { code: string };
  request: { json: () => Promise<object> };
};
type Handler = (event: Event) => Promise<Response>;
type Load = (event: Event) => Promise<{
  joined: { self: Member; members: Member[]; match: Member | null };
}>;

function fixture(t: TestContext) {
  const sqlite = new DatabaseSync(":memory:");
  t.after(() => sqlite.close());
  // Exercise the routes' real Drizzle queries against disposable SQL data.
  sqlite.exec(`
    PRAGMA automatic_index=OFF;
    CREATE TABLE "user" (id TEXT PRIMARY KEY, name TEXT);
    CREATE TABLE swap_group (id INTEGER PRIMARY KEY, created_at TEXT, updated_at TEXT,
      owner_id TEXT, name TEXT, description TEXT, banner INTEGER, code TEXT, closed INTEGER);
    CREATE TABLE swap_group_member (id INTEGER PRIMARY KEY, joined_at TEXT,
      group_id INTEGER, user_id TEXT, message TEXT, hidden_message INTEGER,
      UNIQUE(group_id, user_id));
    CREATE TABLE swap_group_match (id INTEGER PRIMARY KEY, created_at TEXT,
      updated_at TEXT, group_id INTEGER, sender_id TEXT, recipient_id TEXT);
    CREATE TABLE swap_group_restriction (id INTEGER PRIMARY KEY, created_at TEXT,
      updated_at TEXT, group_id INTEGER, sender_id TEXT, recipient_id TEXT);
    INSERT INTO "user" VALUES ('owner', 'Owner'), ('recipient', 'Recipient');
    INSERT INTO swap_group VALUES
      (1, '2026-01-01', '2026-01-01', 'owner', 'Current group', '', 1, 'current', 0),
      (2, '2026-01-01', '2026-01-01', 'owner', 'Other group', '', 1, 'other', 0);
    INSERT INTO swap_group_member VALUES
      (1, '2026-01-01', 1, 'owner', '', 0),
      (2, '2026-01-01', 2, 'recipient', 'Private other-group message', 1),
      (3, '2026-01-01', 1, 'recipient', 'Original message', 0);
    INSERT INTO swap_group_match VALUES
      (1, '2026-01-01', '2026-01-01', 1, 'owner', 'recipient');
  `);

  const db = drizzle(async (query, params) => {
    // Adapt PostgreSQL placeholders and default values for the SQLite fixture.
    const statement = sqlite.prepare(query.replace(/\$\d+/g, "?").replace(/\bdefault\b/g, "NULL"));
    statement.setReturnArrays(true);
    const columns = statement.columns();
    const values = params.map((value) => (typeof value === "boolean" ? Number(value) : value));
    const rows = statement.all(...values) as unknown as unknown[][];
    return {
      rows: rows.map((row) =>
        row.map((value, index) =>
          ["closed", "hidden_message"].includes(columns[index].name) && value !== null
            ? Boolean(value)
            : value,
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
  const { load } = loadModule<{ load: Load }>("../src/routes/g/[code]/+page.server.ts");
  const event = (userId: string, body: object = {}): Event => ({
    locals: { user: { id: userId }, session: {} },
    params: { code: "current" },
    request: { json: async () => body },
  });
  const otherMessage = () =>
    sqlite
      .prepare("SELECT message FROM swap_group_member WHERE group_id=2 AND user_id='recipient'")
      .get()?.message;
  return { route, load, event, otherMessage };
}

test("recipient messages stay in their group after leaving and rejoining", async (t) => {
  const { route, load, event } = fixture(t);
  await route.DELETE(event("recipient", { userId: "recipient" }));
  await route.POST(event("recipient"));
  await route.PATCH(event("recipient", { message: "New message", hidden: false }));

  const { joined } = await load(event("owner"));
  assert.equal(joined.match?.message, "New message");
  assert.equal(joined.match?.hiddenMessage, false);
  assert.equal(joined.members.find((member) => member.id === "recipient")?.message, "New message");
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

  await assert.rejects(
    route.PATCH(event("recipient", { message: "Lost message", hidden: false })),
    {
      status: 403,
    },
  );
  assert.equal(otherMessage(), "Private other-group message");
});

test("current members can save private messages without changing other groups", async (t) => {
  const { route, load, event, otherMessage } = fixture(t);
  const response = await route.PATCH(
    event("recipient", { message: "Private message", hidden: true }),
  );

  assert.equal(response.status, 201);
  const { joined } = await load(event("recipient"));
  assert.equal(joined.self.message, "Private message");
  assert.equal(joined.self.hiddenMessage, true);
  assert.equal(joined.members.find((member) => member.id === "recipient")?.message, "");
  assert.equal(otherMessage(), "Private other-group message");
});
