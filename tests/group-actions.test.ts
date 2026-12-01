import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

function fixture(fetch: typeof globalThis.fetch) {
  const source = readFileSync(
    new URL("../src/routes/g/[code]/group-actions.ts", import.meta.url),
    "utf8",
  );
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  const navigations: string[] = [];
  let refreshes = 0;
  runInNewContext(code, {
    module,
    exports: module.exports,
    fetch,
    require(name: string) {
      if (name === "$app/navigation")
        return {
          goto: async (path: string) => {
            navigations.push(path);
          },
          refreshAll: async () => {
            refreshes++;
          },
        };
      if (name === "$app/paths") return { resolve: (path: string) => path };
      throw new Error(`Unexpected import: ${name}`);
    },
  });
  const actions = module.exports as {
    generateMatches: (code: string) => Promise<{ warning?: string }>;
    deleteGroup: (code: string) => Promise<void>;
  };
  return { actions, navigations, refreshes: () => refreshes };
}

test("failed group mutations preserve the server message without refreshing or navigating", async () => {
  const f = fixture(async () =>
    Response.json({ message: "Unable to generate, check restrictions" }, { status: 400 }),
  );
  await assert.rejects(f.actions.generateMatches("current"), {
    message: "Unable to generate, check restrictions",
  });
  await assert.rejects(f.actions.deleteGroup("current"));
  assert.equal(f.refreshes(), 0);
  assert.deepEqual(f.navigations, []);
});

test("group actions recover meaningful errors from network failures and malformed responses", async () => {
  for (const fetch of [
    async () => {
      throw new TypeError("Network unavailable");
    },
    async () => new Response("Not JSON", { status: 502 }),
  ]) {
    const f = fixture(fetch);
    await assert.rejects(f.actions.generateMatches("current"), {
      message: "Unable to complete this action. Please try again.",
    });
    assert.equal(f.refreshes(), 0);
  }
});
