import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { FormState } from "../src/lib/types.ts";

type Result = { error?: { message?: string; code?: string } };

function fixture(
  pageName: "register" | "login" | "reset-password",
  search = "?code=invitation",
  googleSignInEnabled = false,
) {
  const source = readFileSync(
    new URL(`../src/routes/(auth)/${pageName}/+page.svelte`, import.meta.url),
    "utf8",
  );
  const script = source.match(/<script[^>]*>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script);
  const code = ts.transpileModule(
    `${script}
    export function fill() {
      ${pageName === "reset-password" ? 'newPassword = "new-password"; confirmPassword = "new-password";' : 'email = "  User@example.com  "; password = "test-password";'}
      ${pageName === "register" ? 'name = "Test User";' : ""}
    }
    export const submit = ${pageName === "register" ? "register" : pageName === "login" ? "signIn" : "resetPassword"};
    ${pageName === "login" ? "export { requestPasswordReset, signInWithGoogle };" : ""}
    export function getState() { return { state: formState, message: ${pageName === "login" ? "errorMessage" : "statusMessage"}, ${pageName === "login" ? "sentReset" : ""} }; }
  `,
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
  ).outputText;
  const requests: {
    method: string;
    body: Record<string, unknown>;
    resolve: (result: Result) => void;
    reject: (error: Error) => void;
  }[] = [];
  const method = (name: string) => (body: Record<string, unknown>) =>
    new Promise<Result>((resolve, reject) =>
      requests.push({ method: name, body, resolve, reject }),
    );
  const url = new URL(`http://localhost:3000/${search}`);
  const module = { exports: {} };
  runInNewContext(code, {
    module,
    exports: module.exports,
    $state: (value: unknown) => value,
    $props: () => ({ data: { googleSignInEnabled } }),
    URLSearchParams,
    window: { location: { search: url.search } },
    console,
    require: (name: string) => {
      switch (name) {
        case "#lib/auth-client.js":
          return {
            authClient: {
              signUp: { email: method("signup") },
              signIn: { email: method("signin"), social: method("social-signin") },
              requestPasswordReset: method("request-reset"),
              resetPassword: method("reset"),
            },
          };
        case "#lib/types.ts":
          return { FormState };
        case "$app/navigation":
          return { goto: () => {} };
        case "$app/paths":
          return { resolve: (path: string) => path.replace("/(auth)", "") };
        case "$app/state":
          return { page: { url } };
        case "svelte":
          return { onMount: (fn: () => void) => fn() };
        default:
          throw new Error(`Unexpected import: ${name}`);
      }
    },
  });
  const component = module.exports as {
    fill: () => void;
    submit: () => Promise<void>;
    requestPasswordReset: () => Promise<void>;
    signInWithGoogle: () => Promise<void>;
    getState: () => { state: FormState; message: string; sentReset: boolean };
  };
  component.fill();
  return { component, requests, source };
}

test("Google sign-in does not submit when the provider is unavailable", async () => {
  const { component, requests } = fixture("login");

  await component.signInWithGoogle();

  assert.equal(requests.length, 0);
  assert.equal(component.getState().state, FormState.Idle);
});

test("Google sign-in preserves invitations, blocks duplicate requests, and recovers from failure", async () => {
  const { component, requests } = fixture("login", "?code=invitation", true);
  const first = component.signInWithGoogle();

  assert.equal(component.getState().state, FormState.Pending);
  await component.signInWithGoogle();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].method, "social-signin");
  assert.equal(requests[0].body.provider, "google");
  assert.equal(requests[0].body.callbackURL, "/g/invitation");

  requests[0].reject(new Error("Network unavailable"));
  await first;
  assert.equal(component.getState().state, FormState.Error);
  assert.ok(component.getState().message);

  const retry = component.signInWithGoogle();
  requests[1].resolve({});
  await retry;
  assert.equal(component.getState().state, FormState.Idle);
});

for (const page of ["register", "login", "reset-password"] as const) {
  test(`${page} blocks duplicate submissions, recovers from network failure, and can retry`, async () => {
    const { component, requests } = fixture(page, "?code=invitation&token=reset-token");
    const first = component.submit();
    assert.equal(component.getState().state, FormState.Pending);
    await component.submit();
    assert.equal(requests.length, 1);
    requests[0].reject(new Error("Network unavailable"));
    await first;
    assert.equal(component.getState().state, FormState.Error);
    assert.ok(component.getState().message);
    const retry = component.submit();
    requests[1].resolve({});
    await retry;
    assert.notEqual(component.getState().state, FormState.Pending);
    if (page !== "reset-password") {
      assert.equal(requests[1].body.email, "User@example.com");
      assert.equal(requests[1].body.callbackURL, "/g/invitation");
    }
  });
}

test("password reset request reports success only after delivery and remains retryable", async () => {
  const { component, requests } = fixture("login");
  const failed = component.requestPasswordReset();
  assert.equal(component.getState().sentReset, false);
  await component.requestPasswordReset();
  assert.equal(requests.length, 1);
  requests[0].resolve({ error: { message: "Email unavailable" } });
  await failed;
  assert.equal(component.getState().sentReset, false);
  assert.equal(component.getState().message, "Email unavailable");
  const retry = component.requestPasswordReset();
  requests[1].resolve({});
  await retry;
  assert.equal(component.getState().sentReset, true);
});

test("missing and expired password reset links show a visible error", async () => {
  for (const search of ["", "?error=INVALID_TOKEN"]) {
    const { component, requests } = fixture("reset-password", search);
    await component.submit();
    assert.equal(requests.length, 0);
    assert.equal(component.getState().state, FormState.Error);
    assert.ok(component.getState().message);
  }
});
