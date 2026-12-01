import assert from "node:assert/strict";
import test from "node:test";
import { componentURL, render } from "./helpers/render-component.ts";

test("names at the truncation boundary remain intact and longer names show an ellipsis", async () => {
  const { default: component } = await import(
    componentURL(new URL("../src/lib/components/ui/truncate.svelte", import.meta.url))
  );
  for (const [value, expected] of [
    ["123456789012345", "123456789012345"],
    ["1234567890123456", "1234567890123456"],
    ["12345678901234567", "123456789012345…"],
  ]) {
    const html = render(component, { props: { value } }).body;
    assert.ok(html.includes(`<span>${expected}</span>`));
  }
});
