import assert from "node:assert/strict";
import test from "node:test";
import { FormState } from "../src/lib/types.ts";
import { scriptFixture } from "./helpers/script-fixture.ts";

test("group controls surface committed notification warnings and reject duplicate actions", async () => {
  const component = scriptFixture(
    "../src/routes/g/[code]/controls-bar.svelte",
    `
    export { runAction };
    export const getState = () => ({ state: formState, message: statusMessage });
  `,
    {
      $props: () => ({ joined: { group: { code: "current" } } }),
      $derived: (value: unknown) => value,
      require(name: string) {
        if (name === "#lib/types.ts") return { FormState };
        if (name === "$app/state")
          return { page: { url: new URL("https://example.com/g/current") } };
        throw new Error(`Unexpected import: ${name}`);
      },
    },
  ) as {
    runAction: (action: () => Promise<{ warning?: string }>) => Promise<void>;
    getState: () => { state: FormState; message: string };
  };
  let finish: (result: { warning?: string }) => void = () => {};
  const pending = component.runAction(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  let duplicateRan = false;
  await component.runAction(async () => {
    duplicateRan = true;
    return {};
  });
  assert.equal(duplicateRan, false);
  finish({ warning: "Matches saved, but some emails failed" });
  await pending;
  assert.equal(component.getState().state, FormState.Error);
  assert.equal(component.getState().message, "Matches saved, but some emails failed");

  await component.runAction(async () => {
    throw new Error("Group is closed");
  });
  assert.equal(component.getState().state, FormState.Error);
  assert.equal(component.getState().message, "Group is closed");
});
