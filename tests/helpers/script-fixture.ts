import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";

export function scriptFixture(path: string, extra: string, context: Record<string, unknown>) {
  const source = readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const script = source.match(/<script[^>]*>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script);
  const code = ts.transpileModule(script + extra, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  runInNewContext(code, {
    module,
    exports: module.exports,
    $state: (value: unknown) => value,
    Error,
    ...context,
  });
  return module.exports;
}
