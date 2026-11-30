import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { compileModule } from "svelte/compiler";
import ts from "typescript";
import type { PostsFeed } from "../src/lib/posts-feed.svelte.ts";
import type { Post } from "../src/lib/types.ts";

const source = readFileSync(new URL("../src/lib/posts-feed.svelte.ts", import.meta.url), "utf8");
const javascript = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const compiled = compileModule(javascript, {
  filename: "posts-feed.svelte.js",
  generate: "client",
});
const code = ts.transpileModule(compiled.js.code, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const requireModule = createRequire(import.meta.url);

function post(id: number, message = `Post ${id}`): Post {
  return {
    id,
    name: "Alice",
    userId: "alice",
    message,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
  };
}

function fixture(nextCursor: string | null = "next") {
  const requests: {
    url: string;
    resolve: (response: Response) => void;
    reject: (reason: unknown) => void;
  }[] = [];
  const module = { exports: {} };
  runInNewContext(code, {
    module,
    exports: module.exports,
    Date,
    Error,
    Set,
    URLSearchParams,
    require(name: string) {
      assert.ok(["svelte/internal/client", "svelte/reactivity"].includes(name));
      return requireModule(name);
    },
    fetch: (url: string) =>
      new Promise<Response>((resolve, reject) => {
        requests.push({ url, resolve, reject });
      }),
  });
  const { PostsFeed: Feed } = module.exports as { PostsFeed: typeof PostsFeed };
  const initialPosts = [post(3), post(2), post(1)];
  const feed = new Feed("current", { posts: initialPosts, nextCursor });
  return { feed, requests, Feed };
}

test("load more appends unique posts, converts dates, and stops at exhaustion", async () => {
  const { feed, requests } = fixture();
  const pending = feed.loadMore();
  assert.equal(feed.loading, "more");
  assert.equal(requests[0].url, "/api/group/current/post?cursor=next");
  await feed.loadMore();
  assert.equal(requests.length, 1);
  requests[0].resolve(
    Response.json({ posts: [post(1), post(4), post(4), post(5)], nextCursor: null }),
  );
  await pending;
  assert.deepEqual([...feed.posts.map((item) => item.id)], [3, 2, 1, 4, 5]);
  assert.ok(feed.posts[3].createdAt instanceof Date);
  assert.ok(feed.posts[3].updatedAt instanceof Date);
  assert.equal(feed.nextCursor, null);
  assert.equal(feed.loading, null);
  await feed.loadMore();
  assert.equal(requests.length, 1);
});

test("HTTP failures preserve posts and cursor and allow retry", async () => {
  const { feed, requests } = fixture();
  const original = feed.posts;
  const pending = feed.loadMore();
  requests[0].resolve(Response.json({ message: "Please retry" }, { status: 503 }));
  await pending;
  assert.equal(feed.posts, original);
  assert.equal(feed.nextCursor, "next");
  assert.equal(feed.loading, null);
  assert.equal(feed.error, "Please retry");
  const retry = feed.loadMore();
  assert.equal(feed.error, "");
  assert.equal(requests[1].url, requests[0].url);
  requests[1].resolve(Response.json({ posts: [post(4)], nextCursor: "last" }));
  await retry;
  assert.equal(feed.posts.length, 4);
  assert.equal(feed.nextCursor, "last");
});

test("network and invalid JSON failures leave the feed usable", async () => {
  for (const failure of ["network", "json"]) {
    const { feed, requests } = fixture();
    const original = feed.posts;
    const pending = feed.loadMore();
    if (failure === "network") requests[0].reject(new TypeError("Failed to fetch"));
    else requests[0].resolve(new Response("Not JSON"));
    await pending;
    assert.equal(feed.posts, original);
    assert.equal(feed.nextCursor, "next");
    assert.equal(feed.loading, null);
    assert.ok(feed.error);
  }
});

test("explicit refresh replaces accumulated posts and supersedes pending pagination", async () => {
  for (const resolveOldFirst of [true, false]) {
    const { feed, requests } = fixture();
    const more = feed.loadMore();
    const refresh = feed.refresh();
    await feed.refresh();
    assert.equal(requests.length, 2);
    assert.equal(requests[1].url, "/api/group/current/post");
    const resolveMore = async () => {
      requests[0].resolve(Response.json({ posts: [post(4)], nextCursor: "old" }));
      await more;
    };
    if (resolveOldFirst) {
      await resolveMore();
      assert.equal(feed.loading, "refresh");
    }
    requests[1].resolve(Response.json({ posts: [post(9)], nextCursor: "fresh" }));
    assert.equal(await refresh, true);
    if (!resolveOldFirst) await resolveMore();
    assert.deepEqual([...feed.posts.map((item) => item.id)], [9]);
    assert.equal(feed.nextCursor, "fresh");
    assert.equal(feed.loading, null);
  }
});

test("failed refresh preserves loaded history and ignores stale pagination errors", async () => {
  const { feed, requests } = fixture();
  const original = feed.posts;
  const more = feed.loadMore();
  const refresh = feed.refresh();
  requests[1].resolve(Response.json({ message: "Refresh failed" }, { status: 503 }));
  assert.equal(await refresh, false);
  requests[0].reject(new Error("Old failure"));
  await more;
  assert.equal(feed.posts, original);
  assert.equal(feed.nextCursor, "next");
  assert.equal(feed.error, "Refresh failed");
});

test("own mutations update loaded history and invalidate stale responses", async () => {
  for (const action of ["prepend", "update", "remove"] as const) {
    const { feed, requests } = fixture();
    const more = feed.loadMore();
    if (action === "prepend") feed.prepend(post(6));
    if (action === "update") feed.update(post(2, "Edited"));
    if (action === "remove") feed.remove(2);
    assert.equal(feed.loading, null);
    const posts = feed.posts;
    requests[0].resolve(Response.json({ posts: [post(2), post(4)], nextCursor: null }));
    await more;
    assert.equal(feed.posts, posts);
    assert.equal(feed.nextCursor, "next");
    if (action === "prepend") assert.equal(feed.posts[0].id, 6);
    if (action === "update") assert.equal(feed.posts[1].message, "Edited");
    if (action === "remove") assert.ok(feed.posts.every((item) => item.id !== 2));
  }
});

test("a response for a previous group cannot change a new group's feed", async () => {
  const { feed, requests, Feed } = fixture();
  const pending = feed.loadMore();
  const other = new Feed("other", { posts: [post(100)], nextCursor: null });
  requests[0].resolve(Response.json({ posts: [post(4)], nextCursor: null }));
  await pending;
  assert.deepEqual([...other.posts.map((item) => item.id)], [100]);
  assert.equal(other.nextCursor, null);
  assert.equal(other.loading, null);
});
