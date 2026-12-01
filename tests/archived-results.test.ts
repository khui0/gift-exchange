import assert from "node:assert/strict";
import test from "node:test";
import { componentURL, render } from "./helpers/render-component.ts";

test("archived groups retain access to a surviving match alongside the owner warning", async () => {
  const { default: component } = await import(
    componentURL(new URL("../src/routes/g/[code]/group-alerts.svelte", import.meta.url))
  );
  const props = {
    joined: {
      archived: true,
      group: { owner: null, closed: true },
      self: { message: "" },
      match: { updatedAt: new Date() },
    },
    resultsModal: { show() {} },
  };
  const html = render(component, { props }).body;
  assert.match(html, /This group does not have an owner/);
  assert.match(html, /View Results/);
  assert.doesNotMatch(html, /You haven't set a message/);
});
