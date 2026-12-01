import assert from "node:assert/strict";
import * as crypto from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test, { type TestContext } from "node:test";
import { runInNewContext } from "node:vm";
import * as betterAuth from "better-auth";
import * as authApi from "better-auth/api";
import * as svelteKit from "better-auth/svelte-kit";
import { memoryAdapter } from "better-auth/adapters/memory";
import * as operators from "drizzle-orm";
import { drizzle } from "drizzle-orm/pg-proxy";
import ts from "typescript";
import * as schema from "../src/lib/server/db/schema.ts";

function fixture(t: TestContext) {
  const sqlite = new DatabaseSync(":memory:");
  t.after(() => sqlite.close());
  sqlite.exec(`CREATE TABLE verification (
    id TEXT PRIMARY KEY, identifier TEXT NOT NULL, value TEXT NOT NULL,
    expires_at TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
  )`);
  const db = drizzle(async (query, params) => {
    const statement = sqlite.prepare(query.replace(/\$\d+/g, "?"));
    statement.setReturnArrays(true);
    return { rows: statement.all(...params) as unknown[][] };
  });
  const data: Record<string, Record<string, unknown>[]> = {
    user: [],
    account: [],
    session: [],
    verification: [],
  };
  const deliveries: { to: string; name: string; url: string }[] = [];
  let send: () => Promise<void> = async () => {};
  const email = {
    sendVerifyEmail: async (to: string, name: string, url: string) => {
      deliveries.push({ to, name, url });
      await send();
    },
  };
  function loadModule<T>(path: string): T {
    const code = ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const module = { exports: {} };
    runInNewContext(code, {
      module,
      exports: module.exports,
      console,
      URL,
      Date,
      require: (name: string) => {
        switch (name) {
          case "#lib/server/db/index.js":
            return { db };
          case "#lib/server/db/schema.js":
            return schema;
          case "$app/env":
            return { dev: false };
          case "$app/env/private":
            return {
              APP_URL: "http://localhost:3000",
              BETTER_AUTH_SECRET: "test-verification-secret-at-least-32-characters",
            };
          case "$app/server":
            return { getRequestEvent: () => undefined };
          case "better-auth/svelte-kit":
            return svelteKit;
          case "better-auth":
            return {
              ...betterAuth,
              betterAuth: (options: betterAuth.BetterAuthOptions) =>
                betterAuth.betterAuth({
                  ...options,
                  secret: "test-verification-secret-at-least-32-characters",
                  logger: { disabled: true },
                }),
            };
          case "better-auth/api":
            return authApi;
          case "better-auth/adapters/drizzle":
            return { drizzleAdapter: () => memoryAdapter(data) };
          case "drizzle-orm":
            return operators;
          case "node:crypto":
            return crypto;
          case "#lib/server/email.svelte.ts":
          case "./email.svelte":
            return email;
          case "./server/verification":
            return loadModule("../src/lib/server/verification.ts");
          default:
            throw new Error(`Unexpected import: ${name}`);
        }
      },
    });
    return module.exports as T;
  }
  const { auth } = loadModule<{ auth: ReturnType<typeof betterAuth.betterAuth> }>(
    "../src/lib/auth.ts",
  );
  const signup = (password = "original-password", callbackURL = "/g/invitation") =>
    auth.handler(
      new Request("http://localhost:3000/api/auth/sign-up/email", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({
          name: "Original name",
          email: "retry@example.com",
          password,
          callbackURL,
        }),
      }),
    );
  const resend = () =>
    auth.handler(
      new Request("http://localhost:3000/api/auth/send-verification-email", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({ email: "retry@example.com", callbackURL: "/g/invitation" }),
      }),
    );
  return {
    auth,
    signup,
    resend,
    data,
    deliveries,
    sqlite,
    setSend: (fn: typeof send) => {
      send = fn;
    },
  };
}

test("verification links use APP_URL for signup, duplicate signup, and explicit resend", async (t) => {
  const f = fixture(t);
  assert.equal(f.auth.options.baseURL, "http://localhost:3000");
  assert.equal((await f.signup()).status, 200);
  f.sqlite.prepare("UPDATE verification SET expires_at = ?").run("2000-01-01T00:00:00.000Z");
  assert.equal((await f.signup()).status, 200);
  f.sqlite.prepare("UPDATE verification SET expires_at = ?").run("2000-01-01T00:00:00.000Z");
  assert.equal((await f.resend()).status, 200);
  assert.equal(f.deliveries.length, 3);
  for (const { url } of f.deliveries) {
    assert.equal(URL.canParse(url), true, "Verification links must be absolute URLs");
    const link = new URL(url);
    assert.equal(link.origin, "http://localhost:3000");
    assert.equal(link.pathname, "/api/auth/verify-email");
    assert.equal(link.searchParams.has("token"), true);
    assert.equal(link.searchParams.get("callbackURL"), "/g/invitation");
  }
});

test("signup retry sends verification after SMTP failure without replacing credentials", async (t) => {
  const f = fixture(t);
  f.setSend(async () => {
    throw new Error("SMTP timeout");
  });
  assert.equal((await f.signup()).status, 200);
  assert.equal(f.data.user.length, 1);
  assert.equal(f.data.account.length, 1);
  const password = f.data.account[0].password;
  f.setSend(async () => {});
  assert.equal((await f.signup("replacement-password")).status, 200);
  assert.equal(f.deliveries.length, 2);
  assert.equal(f.data.user.length, 1);
  assert.equal(f.data.account.length, 1);
  assert.equal(f.data.account[0].password, password);
  assert.equal(new URL(f.deliveries[1].url).searchParams.get("callbackURL"), "/g/invitation");
});

test("verified accounts receive no verification on duplicate signup or resend", async (t) => {
  const f = fixture(t);
  await f.signup();
  f.data.user[0].emailVerified = true;
  assert.equal((await f.signup()).status, 200);
  assert.equal((await f.resend()).status, 200);
  assert.equal(f.deliveries.length, 1);
});

test("explicit resend failure returns an error and allows another attempt", async (t) => {
  const f = fixture(t);
  f.setSend(async () => {
    throw new Error("SMTP timeout");
  });
  await f.signup();
  assert.equal((await f.resend()).status, 500);
  f.setSend(async () => {});
  assert.equal((await f.resend()).status, 200);
  assert.equal(f.deliveries.length, 3);
});

test("signup and explicit resend share a cooldown that expires", async (t) => {
  const f = fixture(t);
  await f.signup();
  await f.signup();
  assert.equal((await f.resend()).status, 429);
  assert.equal(f.deliveries.length, 1);
  f.sqlite.prepare("UPDATE verification SET expires_at = ?").run("2000-01-01T00:00:00.000Z");
  assert.equal((await f.resend()).status, 200);
  assert.equal(f.deliveries.length, 2);
});

test("concurrent requests reserve only one verification send", async (t) => {
  const f = fixture(t);
  f.setSend(async () => {
    throw new Error("SMTP timeout");
  });
  await f.signup();
  const delivery = Promise.withResolvers<void>();
  const started = Promise.withResolvers<void>();
  t.after(() => delivery.resolve());
  f.setSend(() => {
    started.resolve();
    return delivery.promise;
  });
  const sending = f.resend();
  await started.promise;
  assert.equal((await f.resend()).status, 429);
  assert.equal(f.deliveries.length, 2);
  delivery.resolve();
  assert.equal((await sending).status, 200);
});
