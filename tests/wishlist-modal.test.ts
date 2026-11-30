import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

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
    export function getState() { return { name: nameValue, items: wishlistValue }; }`,
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
  ).outputText;
  const requests: { resolve: (response: Response) => void }[] = [];
  const module = { exports: {} };
  runInNewContext(code, {
    module,
    exports: module.exports,
    require: () => ({}),
    $state: (value: unknown) => value,
    $props: () => ({ code: "current" }),
    fetch: () => new Promise<Response>((resolve) => requests.push({ resolve })),
  });
  const component = module.exports as {
    show: (userId: string, name: string) => Promise<void>;
    getState: () => { name: string; items: Item[] };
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
