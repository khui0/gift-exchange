import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { FormState } from "../src/lib/types.ts";

function fixture(page: "register" | "login") {
  const source = readFileSync(
    new URL(`../src/routes/(auth)/${page}/+page.svelte`, import.meta.url),
    "utf8",
  );
  const script = source.match(/<script[^>]*>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script);
  const state =
    page === "register"
      ? "{ state: formState, message: statusMessage }"
      : "{ state: verificationState, message: verificationMessage }";
  const code = ts.transpileModule(
    `${script}
    email = "retry@example.com";
    export const prepare = ${page === "register" ? "register" : "signIn"};
    export { resendVerifyEmail };
    export function getState() { return ${state}; }
  `,
    {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    },
  ).outputText;
  type Result = { error?: { message?: string } };
  const requests: {
    body: { email: string; callbackURL: string };
    resolve: (result: Result) => void;
    reject: (error: Error) => void;
  }[] = [];
  const authClient = {
    signUp: {
      email: async (
        _body: unknown,
        callbacks: { onRequest: () => void; onSuccess: () => void },
      ) => {
        callbacks.onRequest();
        callbacks.onSuccess();
      },
    },
    signIn: { email: async () => ({ error: { code: "EMAIL_NOT_VERIFIED" } }) },
    sendVerificationEmail: (body: { email: string; callbackURL: string }) =>
      new Promise<Result>((resolve, reject) => requests.push({ body, resolve, reject })),
  };
  const module = { exports: {} };
  runInNewContext(code, {
    module,
    exports: module.exports,
    $state: (value: unknown) => value,
    window: { location: { search: "?code=invitation" } },
    URLSearchParams,
    require: (name: string) => {
      switch (name) {
        case "#lib/auth-client.js":
          return { authClient };
        case "#lib/types.ts":
          return { FormState };
        case "$app/navigation":
          return { goto: () => {} };
        case "$app/paths":
          return { resolve: (path: string) => path };
        case "$app/state":
          return { page: { url: new URL("http://localhost:3000") } };
        default:
          throw new Error(`Unexpected import: ${name}`);
      }
    },
  });
  return {
    component: module.exports as {
      prepare: () => Promise<void>;
      resendVerifyEmail: () => Promise<void>;
      getState: () => { state: FormState; message: string };
    },
    requests,
  };
}

for (const page of ["register", "login"] as const) {
  test(`${page} resend waits for success, shows errors, and remains retryable`, async () => {
    const { component, requests } = fixture(page);
    await component.prepare();
    const failed = component.resendVerifyEmail();
    assert.equal(component.getState().state, FormState.Pending);
    assert.equal(component.getState().message, "");
    await component.resendVerifyEmail();
    assert.equal(requests.length, 1, "Repeated clicks must not issue concurrent requests");
    requests[0].resolve({ error: { message: "Please wait a minute before trying again." } });
    await failed;
    assert.equal(component.getState().state, FormState.Error);
    assert.equal(component.getState().message, "Please wait a minute before trying again.");

    const retry = component.resendVerifyEmail();
    assert.equal(component.getState().state, FormState.Pending);
    requests[1].resolve({});
    await retry;
    assert.equal(component.getState().state, FormState.Success);
    assert.match(component.getState().message, /an email has been sent/);
    for (const { body } of requests) {
      assert.equal(body.email, "retry@example.com");
      assert.equal(body.callbackURL, "/g/invitation");
    }

    const offline = component.resendVerifyEmail();
    assert.equal(component.getState().message, "");
    requests[2].reject(new Error("Network unavailable"));
    await offline;
    assert.equal(component.getState().state, FormState.Error);
    assert.match(component.getState().message, /Unable to send verification email/);
    const recovery = component.resendVerifyEmail();
    requests[3].resolve({});
    await recovery;
    assert.equal(component.getState().state, FormState.Success);
  });
}
