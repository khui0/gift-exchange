import assert from "node:assert/strict";
import test from "node:test";
import { FormState } from "../src/lib/types.ts";
import { scriptFixture } from "./helpers/script-fixture.ts";

test("group creation blocks duplicate submissions, reports failed responses, and remains retryable", async () => {
  const requests: { resolve: (response: Response) => void; reject: (error: Error) => void }[] = [];
  const navigations: string[] = [];
  let finishNavigation: () => void = () => assert.fail("Navigation has not started");
  const component = scriptFixture(
    "../src/routes/create/+page.svelte",
    `
    groupName = "My group"; groupDescription = "A gift exchange";
    export const submit = () => createGroup({ preventDefault() {} });
    export const getState = () => ({ state: formState, message: statusMessage });
  `,
    {
      fetch: () => new Promise<Response>((resolve, reject) => requests.push({ resolve, reject })),
      require(name: string) {
        if (name === "#lib/types.ts") return { FormState };
        if (name === "$app/navigation")
          return {
            goto: (path: string) =>
              new Promise<void>((resolve) => {
                navigations.push(path);
                finishNavigation = resolve;
              }),
          };
        if (name === "$app/paths")
          return { resolve: (_: string, params: { code: string }) => `/g/${params.code}` };
        throw new Error(`Unexpected import: ${name}`);
      },
    },
  ) as { submit: () => Promise<void>; getState: () => { state: FormState; message: string } };

  let pending = component.submit();
  await component.submit();
  assert.equal(requests.length, 1);
  assert.equal(component.getState().state, FormState.Pending);
  requests[0].reject(new TypeError("Network unavailable"));
  await pending;
  assert.equal(component.getState().state, FormState.Error);
  assert.ok(component.getState().message);

  pending = component.submit();
  requests[1].resolve(
    Response.json({ message: "Maximum number of groups exceeded (5)" }, { status: 403 }),
  );
  await pending;
  assert.equal(component.getState().message, "Maximum number of groups exceeded (5)");
  assert.deepEqual(navigations, []);

  pending = component.submit();
  requests[2].resolve(new Response("Invalid JSON"));
  await pending;
  assert.equal(component.getState().state, FormState.Error);

  pending = component.submit();
  requests[3].resolve(Response.json({ code: "current" }, { status: 201 }));
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(component.getState().state, FormState.Pending);
  await component.submit();
  assert.equal(requests.length, 4);
  finishNavigation();
  await pending;
  assert.equal(component.getState().state, FormState.Success);
  assert.deepEqual(navigations, ["/g/current"]);
});

test("a failed navigation retries opening the committed group without creating another", async () => {
  let creations = 0;
  const navigations: string[] = [];
  const component = scriptFixture(
    "../src/routes/create/+page.svelte",
    `
      groupName = "My group"; groupDescription = "A gift exchange";
      export const submit = () => createGroup({ preventDefault() {} });
      export const getState = () => ({ state: formState, message: statusMessage });
    `,
    {
      fetch: async () => {
        creations++;
        return Response.json({ code: "current" }, { status: 201 });
      },
      require(name: string) {
        if (name === "#lib/types.ts") return { FormState };
        if (name === "$app/navigation")
          return {
            goto: async (path: string) => {
              navigations.push(path);
              if (navigations.length === 1) throw new Error("Navigation failed");
            },
          };
        if (name === "$app/paths")
          return { resolve: (_: string, params: { code: string }) => `/g/${params.code}` };
        throw new Error(`Unexpected import: ${name}`);
      },
    },
  ) as { submit: () => Promise<void>; getState: () => { state: FormState; message: string } };

  await component.submit();
  assert.equal(component.getState().state, FormState.Error);
  assert.match(component.getState().message, /group was created/i);

  await component.submit();
  assert.equal(component.getState().state, FormState.Success);
  assert.equal(creations, 1);
  assert.deepEqual(navigations, ["/g/current", "/g/current"]);
});
