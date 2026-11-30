import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { FormState } from "../src/lib/types.ts";

type Item = { id: number; name: string };

function fixture() {
  const source = readFileSync(
    new URL("../src/lib/components/group/view-wishlist-modal.svelte", import.meta.url),
    "utf8",
  );
  const script = source.match(/<script[^>]*>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script);
  // Exercise the component's real async handler with controlled response timing.
  const code = ts.transpileModule(
    `${script}
    modal = { show() {} };
    export function getState() {
      return { name: nameValue, items: wishlistValue, state: formState, message: statusMessage };
    }`,
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
  ).outputText;
  const requests: {
    resolve: (response: Response) => void;
    reject: (reason: unknown) => void;
  }[] = [];
  const module = { exports: {} };
  runInNewContext(code, {
    module,
    exports: module.exports,
    require: (name: string) => {
      if (name === "#lib/types.ts") return { FormState };
      throw new Error(`Unexpected test import: ${name}`);
    },
    $state: (value: unknown) => value,
    $props: () => ({ code: "current" }),
    fetch: () => new Promise<Response>((resolve, reject) => requests.push({ resolve, reject })),
  });
  const component = module.exports as {
    show: (userId: string, name: string) => Promise<void>;
    getState: () => { name: string; items: Item[]; state: FormState; message: string };
  };
  return { component, requests };
}

test("opening another member's wishlist clears the previous items immediately", async () => {
  const { component, requests } = fixture();
  const alice = component.show("alice", "Alice");
  requests[0].resolve(Response.json([{ id: 1, name: "Alice item" }]));
  await alice;
  assert.equal(component.getState().items[0].name, "Alice item");

  const bob = component.show("bob", "Bob");
  assert.equal(component.getState().name, "Bob");
  assert.equal(component.getState().items.length, 0);
  requests[1].resolve(Response.json([]));
  await bob;
  assert.equal(component.getState().items.length, 0);
});

test("a slow response cannot replace the most recently selected member's wishlist", async () => {
  const { component, requests } = fixture();
  const bob = component.show("bob", "Bob");
  const carol = component.show("carol", "Carol");
  requests[1].resolve(Response.json([{ id: 2, name: "Carol item" }]));
  await carol;
  requests[0].resolve(Response.json([{ id: 1, name: "Bob item" }]));
  await bob;

  assert.equal(component.getState().name, "Carol");
  assert.equal(component.getState().items[0].name, "Carol item");
});

test("an HTTP error displays the server message and stops loading", async () => {
  const { component, requests } = fixture();
  const request = component.show("alice", "Alice");
  requests[0].resolve(
    Response.json({ message: "You no longer belong to this group" }, { status: 403 }),
  );
  await request;

  assert.equal(component.getState().state, FormState.Error);
  assert.equal(component.getState().message, "You no longer belong to this group");
});

test("an old HTTP failure cannot stop the latest request from loading", async () => {
  const { component, requests } = fixture();
  const alice = component.show("alice", "Alice");
  const bob = component.show("bob", "Bob");
  requests[0].resolve(Response.json({ message: "Alice failed" }, { status: 403 }));
  await alice;

  assert.equal(component.getState().name, "Bob");
  assert.equal(component.getState().state, FormState.Pending);
  assert.equal(component.getState().message, "");
  requests[1].resolve(Response.json([]));
  await bob;
});

test("an old HTTP failure cannot overwrite the latest successful request's status", async () => {
  const { component, requests } = fixture();
  const alice = component.show("alice", "Alice");
  const bob = component.show("bob", "Bob");
  requests[1].resolve(Response.json([{ id: 2, name: "Bob item" }]));
  await bob;
  requests[0].resolve(Response.json({ message: "Alice failed" }, { status: 403 }));
  await alice;

  assert.equal(component.getState().name, "Bob");
  assert.equal(component.getState().items[0].name, "Bob item");
  assert.equal(component.getState().state, FormState.Idle);
  assert.equal(component.getState().message, "");
});

test("a selection change while an error body is loading ignores that error", async () => {
  const { component, requests } = fixture();
  let finishBody: (body: string) => void = () => assert.fail("Response stream not initialized");
  const stream = new ReadableStream({
    start(controller) {
      finishBody = (body) => {
        controller.enqueue(new TextEncoder().encode(body));
        controller.close();
      };
    },
  });
  const alice = component.show("alice", "Alice");
  requests[0].resolve(new Response(stream, { status: 403 }));
  await Promise.resolve();
  const bob = component.show("bob", "Bob");
  requests[1].resolve(Response.json([{ id: 2, name: "Bob item" }]));
  await bob;
  finishBody(JSON.stringify({ message: "Alice failed" }));
  await alice;

  assert.equal(component.getState().state, FormState.Idle);
  assert.equal(component.getState().message, "");
  assert.equal(component.getState().items[0].name, "Bob item");
});

test("a network failure displays an error and stops loading", async () => {
  const { component, requests } = fixture();
  const request = component.show("alice", "Alice");
  requests[0].reject(new TypeError("Failed to fetch"));
  await request;

  assert.equal(component.getState().state, FormState.Error);
  assert.ok(component.getState().message.length > 0);
});

test("invalid JSON in success or error responses displays an error and stops loading", async () => {
  for (const status of [200, 500]) {
    const { component, requests } = fixture();
    const request = component.show("alice", "Alice");
    requests[0].resolve(new Response("Not JSON", { status }));
    await request;

    assert.equal(component.getState().state, FormState.Error);
    assert.ok(component.getState().message.length > 0);
  }
});

test("an old network failure cannot overwrite the latest successful request", async () => {
  const { component, requests } = fixture();
  const alice = component.show("alice", "Alice");
  const bob = component.show("bob", "Bob");
  requests[1].resolve(Response.json([{ id: 2, name: "Bob item" }]));
  await bob;
  requests[0].reject(new TypeError("Failed to fetch"));
  await alice;

  assert.equal(component.getState().state, FormState.Idle);
  assert.equal(component.getState().message, "");
  assert.equal(component.getState().items[0].name, "Bob item");
});

test("opening a new wishlist clears the previous error while loading", async () => {
  const { component, requests } = fixture();
  const alice = component.show("alice", "Alice");
  requests[0].resolve(Response.json({ message: "Alice failed" }, { status: 403 }));
  await alice;
  const bob = component.show("bob", "Bob");

  assert.equal(component.getState().state, FormState.Pending);
  assert.equal(component.getState().message, "");
  requests[1].resolve(Response.json([]));
  await bob;
});
