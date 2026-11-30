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

const databaseUrl = process.env.TEST_DATABASE_URL;

test(
  "wishlist handlers against PostgreSQL",
  {
    skip: databaseUrl ? false : "Set TEST_DATABASE_URL to run PostgreSQL transaction tests",
  },
  async (t) => {
    assert.ok(databaseUrl);
    const schemaName = `wishlist_test_${randomUUID().replaceAll("-", "")}`;
    const admin = postgres(databaseUrl, { max: 1, onnotice: () => {} });
    const client = postgres(databaseUrl, {
      max: 4,
      connection: { search_path: schemaName },
      onnotice: () => {},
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
    await client.unsafe(`
    CREATE TABLE "user" (id TEXT PRIMARY KEY);
    CREATE TABLE swap_group (
      id SERIAL PRIMARY KEY, code TEXT NOT NULL UNIQUE,
      owner_id TEXT REFERENCES "user"(id) ON DELETE SET NULL
    );
    CREATE TABLE swap_group_member (
      id SERIAL PRIMARY KEY,
      group_id INTEGER NOT NULL REFERENCES swap_group(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      UNIQUE(group_id, user_id)
    );
    CREATE TABLE swap_group_wishlist_item (
      id SERIAL PRIMARY KEY,
      member_id INTEGER NOT NULL REFERENCES swap_group_member(id) ON DELETE CASCADE,
      name TEXT NOT NULL, url TEXT, notes TEXT,
      created_at TIMESTAMP NOT NULL DEFAULT now(),
      updated_at TIMESTAMP NOT NULL DEFAULT now()
    );
  `);

    const db = drizzle(client, { schema });
    type Event = {
      locals: { user?: { id: string }; session?: object };
      params: { code: string };
      request: Request;
      url: URL;
    };
    const source = readFileSync(
      new URL("../src/routes/api/group/[code]/wishlist/+server.ts", import.meta.url),
      "utf8",
    );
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
        default:
          throw new Error(`Unexpected test import: ${name}`);
      }
    };
    runInNewContext(code, { module, exports: module.exports, require, Response });
    const { GET, POST, DELETE } = module.exports as Record<
      "GET" | "POST" | "DELETE",
      (event: Event) => Promise<Response>
    >;
    const event = (body: unknown, userId = "alice", code = "current"): Event => ({
      locals: { user: { id: userId }, session: {} },
      params: { code },
      url: new URL(`http://localhost/api/group/${code}/wishlist`),
      request: new Request("http://localhost/api/group/current/wishlist", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    });
    async function seed() {
      await client.unsafe(
        'TRUNCATE "user", swap_group, swap_group_member, swap_group_wishlist_item RESTART IDENTITY CASCADE',
      );
      await client`INSERT INTO "user" VALUES ('owner'), ('alice'), ('bob'), ('outsider')`;
      await client`INSERT INTO swap_group (code, owner_id) VALUES ('current', 'owner'), ('other', 'owner')`;
      await client`INSERT INTO swap_group_member (group_id, user_id) VALUES
      (1, 'owner'), (1, 'alice'), (1, 'bob'), (2, 'alice')`;
    }
    async function seedItems() {
      await client`INSERT INTO swap_group_wishlist_item (member_id, name)
      SELECT 2, 'Item ' || n FROM generate_series(1, 99) AS n`;
    }
    const getEvent = (targetId = "alice", viewerId = "bob", code = "current"): Event => {
      const request = event({}, viewerId, code);
      request.url.searchParams.set("userId", targetId);
      return request;
    };

    await t.test("only current group members can read wishlists", async () => {
      await seed();
      await POST(event({ name: "Alice item" }));
      await assert.rejects(GET({ ...getEvent(), locals: {} }), { status: 401 });
      await assert.rejects(GET(event({})), { status: 400 });
      await assert.rejects(GET(getEvent("alice", "outsider")), { status: 403 });
      await assert.rejects(GET(getEvent("alice", "bob", "missing")), { status: 403 });
      await assert.rejects(GET(getEvent("alice", "bob", "other")), { status: 403 });
      await client`DELETE FROM swap_group_member WHERE group_id = 1 AND user_id = 'bob'`;
      await assert.rejects(GET(getEvent()), { status: 403 });
    });

    await t.test("reads the selected member's wishlist only in the requested group", async () => {
      await seed();
      await POST(event({ name: "Alice current item" }));
      await POST(event({ name: "Alice other item" }, "alice", "other"));
      await POST(event({ name: "Bob item" }, "bob"));
      const response = await GET(getEvent());
      assert.equal(response.status, 200);
      const items = await response.json();
      assert.deepEqual(
        items.map((item: { name: string }) => item.name),
        ["Alice current item"],
      );
      assert.deepEqual(Object.keys(items[0]).sort(), ["id", "name", "notes", "updatedAt", "url"]);
      assert.deepEqual(await (await GET(getEvent("owner"))).json(), []);
      const own = await GET(getEvent("alice", "alice", "other"));
      assert.deepEqual(
        (await own.json()).map((item: { name: string }) => item.name),
        ["Alice other item"],
      );
    });

    await t.test("wishlists remain readable in archived groups", async () => {
      await seed();
      await POST(event({ name: "Alice item" }));
      await client`UPDATE swap_group SET owner_id = NULL WHERE id = 1`;
      const response = await GET(getEvent());
      assert.equal(response.status, 200);
      assert.equal((await response.json())[0].name, "Alice item");
    });

    await t.test("creates trimmed items for the authenticated membership", async () => {
      await seed();
      const response = await POST(
        event({
          name: "  Book  ",
          url: "https://example.com/book",
          notes: "  Hardcover  ",
          memberId: 3,
        }),
      );
      assert.equal(response.status, 201);
      const [item] = await client`SELECT member_id, name, url, notes FROM swap_group_wishlist_item`;
      assert.equal(item.member_id, 2);
      assert.equal(item.name, "Book");
      assert.equal(item.notes, "Hardcover");
      assert.equal((await POST(event({ name: "Another book" }))).status, 201);
      const [optional] = await client`SELECT url, notes FROM swap_group_wishlist_item WHERE id = 2`;
      assert.equal(optional.url, null);
      assert.equal(optional.notes, null);
    });

    await t.test("rejects invalid input, unauthenticated users, and nonmembers", async () => {
      await seed();
      await assert.rejects(POST({ ...event({ name: "Book" }), locals: {} }), { status: 401 });
      await assert.rejects(POST(event({ name: "Book" }, "outsider")), { status: 403 });
      await assert.rejects(
        POST({
          ...event({}),
          request: new Request("http://localhost", { method: "POST", body: "{" }),
        }),
        { status: 400 },
      );
      for (const body of [
        null,
        {},
        { name: "  " },
        { name: "x".repeat(101) },
        { name: "Book", url: "javascript:alert(1)" },
        { name: "Book", notes: "x".repeat(251) },
      ]) {
        await assert.rejects(POST(event(body)), { status: 400 });
      }
    });

    await t.test("rejects archived groups without inserting an item", async () => {
      await seed();
      await client`UPDATE swap_group SET owner_id = NULL WHERE id = 1`;
      await assert.rejects(POST(event({ name: "Book" })), { status: 403 });
      const [result] = await client`SELECT count(*)::int AS count FROM swap_group_wishlist_item`;
      assert.equal(result.count, 0);
    });

    await t.test("enforces the item cap independently for each membership", async () => {
      await seed();
      await seedItems();
      assert.equal((await POST(event({ name: "Item 100" }))).status, 201);
      await assert.rejects(POST(event({ name: "Item 101" })), { status: 409 });
      assert.equal((await POST(event({ name: "Bob item" }, "bob"))).status, 201);
      assert.equal((await POST(event({ name: "Other group item" }, "alice", "other"))).status, 201);
    });

    await t.test("concurrent requests cannot exceed 100 items", async () => {
      await seed();
      await seedItems();
      const results = await Promise.allSettled(
        Array.from({ length: 10 }, (_, i) => POST(event({ name: `Concurrent item ${i}` }))),
      );
      assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
      for (const result of results) {
        if (result.status === "fulfilled") assert.equal(result.value.status, 201);
        else assert.equal(result.reason.status, 409);
      }
      const [result] =
        await client`SELECT count(*)::int AS count FROM swap_group_wishlist_item WHERE member_id = 2`;
      assert.equal(result.count, 100);
    });

    await t.test("deletes only an own wishlist item in the requested group", async () => {
      await seed();
      await POST(event({ name: "Alice item" }));
      await POST(event({ name: "Another Alice item" }));
      await POST(event({ name: "Bob item" }, "bob"));
      await POST(event({ name: "Other group item" }, "alice", "other"));

      await assert.rejects(DELETE({ ...event({ id: 1 }), locals: {} }), { status: 401 });
      await assert.rejects(DELETE(event({ id: 1 }, "outsider")), { status: 403 });
      await assert.rejects(DELETE(event({ id: 3 })), { status: 404 });
      await assert.rejects(DELETE(event({ id: 1 }, "alice", "other")), { status: 404 });
      await assert.rejects(DELETE(event({ id: "1" })), { status: 400 });

      assert.equal((await DELETE(event({ id: 1 }))).status, 200);
      await assert.rejects(DELETE(event({ id: 1 })), { status: 404 });
      const remaining = await client`SELECT name FROM swap_group_wishlist_item ORDER BY id`;
      assert.deepEqual(
        remaining.map((item) => item.name),
        ["Another Alice item", "Bob item", "Other group item"],
      );
    });

    await t.test(
      "allows own deletion in an archived group but rejects former members",
      async () => {
        await seed();
        await POST(event({ name: "Alice item" }));
        await POST(event({ name: "Bob item" }, "bob"));
        await client`UPDATE swap_group SET owner_id = NULL WHERE id = 1`;
        assert.equal((await DELETE(event({ id: 1 }))).status, 200);

        await client`DELETE FROM swap_group_member WHERE user_id = 'bob'`;
        await assert.rejects(DELETE(event({ id: 2 }, "bob")), { status: 403 });
      },
    );

    await t.test("concurrent deletions report exactly one deleted item", async () => {
      await seed();
      await POST(event({ name: "Alice item" }));
      const results = await Promise.allSettled(
        Array.from({ length: 10 }, () => DELETE(event({ id: 1 }))),
      );
      assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
      for (const result of results) {
        if (result.status === "fulfilled") assert.equal(result.value.status, 200);
        else assert.equal(result.reason.status, 404);
      }
      const [result] = await client`SELECT count(*)::int AS count FROM swap_group_wishlist_item`;
      assert.equal(result.count, 0);
    });
  },
);
