import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import type { RequestEvent } from "@sveltejs/kit";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import * as authApi from "better-auth/api";
import { memoryAdapter } from "better-auth/adapters/memory";
import * as svelteKit from "better-auth/svelte-kit";
import ts from "typescript";

const appOrigin = "https://localhost:5173";
const tailnetOrigin = "https://100.64.0.1:5173";

function fixture(dev = true, extraOrigins = tailnetOrigin) {
  const source = readFileSync(new URL("../src/lib/auth.ts", import.meta.url), "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  runInNewContext(code, {
    module,
    exports: module.exports,
    URL,
    require: (name: string) => {
      switch (name) {
        case "$app/env":
          return { dev };
        case "$app/env/private":
          return {
            APP_URL: appOrigin,
            BETTER_AUTH_SECRET: "test-auth-host-secret-at-least-32-characters",
            BETTER_AUTH_TRUSTED_ORIGINS: extraOrigins,
            GOOGLE_CLIENT_ID: "test-client-id",
            GOOGLE_CLIENT_SECRET: "test-client-secret",
          };
        case "better-auth":
          return {
            betterAuth: (options: BetterAuthOptions) =>
              betterAuth({ ...options, logger: { disabled: true } }),
          };
        case "better-auth/api":
          return authApi;
        case "better-auth/adapters/drizzle":
          return {
            drizzleAdapter: () =>
              memoryAdapter({ user: [], account: [], session: [], verification: [] }),
          };
        case "better-auth/svelte-kit":
          return svelteKit;
        case "$app/server":
          return { getRequestEvent: () => undefined };
        case "#lib/server/db/index.js":
        case "#lib/server/email.svelte.ts":
        case "./server/verification":
          return {};
        default:
          throw new Error(`Unexpected test import: ${name}`);
      }
    },
  });
  const { auth } = module.exports as { auth: ReturnType<typeof betterAuth> };
  const request = (origin: string, path: string, body?: object) => {
    const url = new URL(`/api/auth${path}`, origin);
    return svelteKit.svelteKitHandler({
      auth,
      event: {
        url,
        request: new Request(url, {
          method: body ? "POST" : "GET",
          headers: {
            Origin: origin,
            "Content-Type": "application/json",
            Cookie: "browser-preference=present",
          },
          body: body ? JSON.stringify(body) : undefined,
        }),
      } as RequestEvent,
      building: false,
      resolve: () => new Response("Route not found", { status: 404 }),
    });
  };
  return { auth, request };
}

test("development auth routes handle both localhost and the configured Tailscale origin", async () => {
  const { request } = fixture();
  for (const origin of [tailnetOrigin, appOrigin]) {
    assert.equal((await request(origin, "/get-session")).status, 200);
    const social = await request(origin, "/sign-in/social", { provider: "google" });
    assert.equal(social.status, 200);
    const { url } = await social.json();
    assert.equal(
      new URL(url).searchParams.get("redirect_uri"),
      `${origin}/api/auth/callback/google`,
    );
    const email = await request(origin, "/sign-in/email", {
      email: "missing@example.com",
      password: "test-password",
    });
    assert.equal(email.status, 401);
  }
});

test("development auth rejects sign-in from an unlisted origin", async () => {
  const { request } = fixture();
  assert.equal(
    (await request("https://untrusted.example", "/sign-in/social", { provider: "google" })).status,
    403,
  );
});

test("development without extra origins and production keep APP_URL as the fixed base URL", () => {
  for (const { auth } of [fixture(true, ""), fixture(false)]) {
    assert.equal(auth.options.baseURL, appOrigin);
    assert.equal(
      svelteKit.isAuthPath(`${tailnetOrigin}/api/auth/get-session`, auth.options),
      false,
    );
  }
});
