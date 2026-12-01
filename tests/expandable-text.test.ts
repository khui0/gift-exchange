import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

function fixture() {
  const source = readFileSync(
    new URL("../src/lib/components/ui/expandable-text.svelte", import.meta.url),
    "utf8",
  );
  const script = source.match(/<script[^>]*>([\s\S]*?)<\/script>/)?.[1];
  const resizeHandler = source.match(/<svelte:window onresize=\{([^}]+)\}/)?.[1];
  assert.ok(script);
  assert.ok(resizeHandler);
  const element = { scrollHeight: 480, scrollTop: 0 };
  const observers: { resize?: () => void; mutation?: () => void; disconnected: number } = {
    disconnected: 0,
  };
  const code = ts.transpileModule(
    `${script}
    container = element;
    export const mount = () => attachText(element);
    export function expand() { expanded = true; }
    export const resize = ${resizeHandler};
    export function getState() { return { expanded, scrollHeight }; }
    `,
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
  ).outputText;
  const module = { exports: {} };
  runInNewContext(code, {
    module,
    exports: module.exports,
    require: (name: string) => {
      if (name === "svelte") return { onMount: () => {} };
      throw new Error(`Unexpected test import: ${name}`);
    },
    $state: (value: unknown) => value,
    $derived: (value: unknown) => value,
    $effect: () => {},
    $props: () => ({ value: "A long post" }),
    element,
    window: { getComputedStyle: () => ({ lineHeight: "24px" }) },
    ResizeObserver: class {
      constructor(callback: () => void) {
        observers.resize = callback;
      }
      observe() {}
      disconnect() {
        observers.disconnected++;
      }
    },
    MutationObserver: class {
      constructor(callback: () => void) {
        observers.mutation = callback;
      }
      observe() {}
      disconnect() {
        observers.disconnected++;
      }
    },
  });
  const component = module.exports as {
    mount: () => () => void;
    expand: () => void;
    resize: () => void;
    getState: () => { expanded: boolean; scrollHeight: number };
  };
  return { component, element, observers };
}

test("viewport resizes while reading preserve an expanded post and its scroll position", () => {
  const { component, element } = fixture();
  component.expand();
  element.scrollTop = 120;

  for (const height of [480, 720, 600]) {
    element.scrollHeight = height;
    component.resize();
    assert.equal(component.getState().expanded, true);
    assert.equal(component.getState().scrollHeight, height);
    assert.equal(element.scrollTop, 120);
  }
});

test("measuring a collapsed post updates its height without expanding it", () => {
  const { component, element } = fixture();
  element.scrollHeight = 720;
  component.resize();
  assert.equal(component.getState().expanded, false);
  assert.equal(component.getState().scrollHeight, 720);
});

test("opening initially hidden text and editing its content remeasure overflow", () => {
  const { component, element, observers } = fixture();
  element.scrollHeight = 0;
  const unmount = component.mount();
  assert.equal(component.getState().scrollHeight, 0);

  element.scrollHeight = 240;
  observers.resize?.();
  assert.equal(component.getState().scrollHeight, 240);

  element.scrollHeight = 480;
  observers.mutation?.();
  assert.equal(component.getState().scrollHeight, 480);
  assert.equal(component.getState().expanded, false);

  unmount();
  assert.equal(observers.disconnected, 2);
});
