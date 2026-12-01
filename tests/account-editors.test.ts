import assert from "node:assert/strict";
import test from "node:test";
import { FormState } from "../src/lib/types.ts";
import { scriptFixture } from "./helpers/script-fixture.ts";

for (const { filename, field, property } of [
  { filename: "change-email.svelte", field: "newEmail", property: "email" },
  { filename: "change-username.svelte", field: "newName", property: "name" },
]) {
  test(`${filename} preserves edited drafts on session refresh and unsubscribes on unmount`, () => {
    let mounted: (() => () => void) | undefined;
    let listener: ((value: unknown) => void) | undefined;
    const emit = (value: unknown) => listener?.(value);
    const component = scriptFixture(
      `../src/lib/components/auth/${filename}`,
      `
      export const getDraft = () => ${field};
      export const edit = (value: string) => { ${field} = value; };
    `,
      {
        require(name: string) {
          if (name === "#lib/types.ts") return { FormState };
          if (name === "svelte")
            return {
              onMount: (callback: () => () => void) => {
                mounted = callback;
              },
            };
          if (name === "#lib/auth-client.js")
            return {
              authClient: {
                useSession: () => ({
                  subscribe(callback: (value: unknown) => void) {
                    listener = callback;
                    callback({ data: { user: { [property]: "Original" } } });
                    return () => {
                      listener = undefined;
                    };
                  },
                }),
              },
            };
          throw new Error(`Unexpected import: ${name}`);
        },
      },
    ) as { getDraft: () => string; edit: (value: string) => void };

    assert.equal(listener, undefined);
    assert.ok(mounted);
    const unmount = mounted();
    assert.equal(component.getDraft(), "Original");
    emit({ data: { user: { [property]: "Updated remotely" } } });
    assert.equal(component.getDraft(), "Updated remotely");
    component.edit("Unsaved draft");
    emit({ data: { user: { [property]: "Updated remotely" } } });
    assert.equal(component.getDraft(), "Unsaved draft");
    unmount();
    assert.equal(listener, undefined);
  });
}
