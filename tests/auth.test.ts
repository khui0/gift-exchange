import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import * as betterAuth from "better-auth";
import * as authApi from "better-auth/api";
import * as adapter from "better-auth/adapters/drizzle";
import * as svelteKit from "better-auth/svelte-kit";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import ts from "typescript";
import * as schema from "../src/lib/server/db/schema.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;

test(
  "auth lifecycle against PostgreSQL",
  { skip: databaseUrl ? false : "Set TEST_DATABASE_URL to run PostgreSQL auth tests" },
  async (t) => {
    assert.ok(databaseUrl);
    const schemaName = `auth_test_${randomUUID().replaceAll("-", "")}`;
    const admin = postgres(databaseUrl, { max: 1, onnotice: () => {} });
    const client = postgres(databaseUrl, {
      max: 5,
      connection: { search_path: schemaName, statement_timeout: 10000 },
      onnotice: () => {},
    });
    t.after(async () => {
      await client.end({ timeout: 2 });
      try {
        await admin.unsafe(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
      } finally {
        await admin.end({ timeout: 2 });
      }
    });
    await admin.unsafe(`CREATE SCHEMA "${schemaName}"`);
    await client.unsafe(
      readFileSync(new URL("../drizzle/0000_init.sql", import.meta.url), "utf8").replaceAll(
        '"public".',
        `"${schemaName}".`,
      ),
    );
    const db = drizzle(client, { schema });
    const deliveries: { kind: string; to: string; url: string }[] = [];
    const cookieWrites: string[] = [];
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
        require: (name: string) => {
          switch (name) {
            case "#lib/server/db/index.js":
              return { db };
            case "$app/env":
              return { dev: false };
            case "$app/env/private":
              return {
                APP_URL: "http://localhost:3000",
                BETTER_AUTH_SECRET: "test-auth-secret-at-least-32-characters",
              };
            case "$app/server":
              return {
                getRequestEvent: () => ({
                  cookies: { set: (name: string) => cookieWrites.push(name) },
                }),
              };
            case "better-auth":
              return {
                ...betterAuth,
                betterAuth: (options: betterAuth.BetterAuthOptions) =>
                  betterAuth.betterAuth({
                    ...options,
                    secret: "test-auth-secret-at-least-32-characters",
                    logger: { disabled: true },
                    onAPIError: { onError: () => {} },
                  }),
              };
            case "better-auth/api":
              return authApi;
            case "better-auth/adapters/drizzle":
              return adapter;
            case "better-auth/svelte-kit":
              return svelteKit;
            case "./server/verification":
              return {
                sendVerificationEmailWithCooldown: async (user: { email: string }, url: string) => {
                  deliveries.push({ kind: "verify", to: user.email, url });
                },
              };
            case "#lib/server/email.svelte.ts":
              return {
                sendResetPassword: async (to: string, _name: string, url: string) => {
                  deliveries.push({ kind: "reset", to, url });
                },
                sendChangeEmail: async (
                  to: string,
                  _name: string,
                  _newEmail: string,
                  url: string,
                ) => {
                  deliveries.push({ kind: "change", to, url });
                },
                sendDeleteAccount: async (to: string, _name: string, url: string) => {
                  deliveries.push({ kind: "delete", to, url });
                },
              };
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
    const request = (path: string, body?: object, cookie = "", origin = "http://localhost:3000") =>
      auth.handler(
        new Request(`http://localhost:3000/api/auth${path}`, {
          method: body ? "POST" : "GET",
          headers: { "Content-Type": "application/json", Origin: origin, Cookie: cookie },
          body: body ? JSON.stringify(body) : undefined,
        }),
      );
    const signup = { name: "Test User", email: "auth@example.com", password: "original-password" };
    const cookies = (response: Response) =>
      response.headers
        .getSetCookie()
        .map((value) => value.split(";")[0])
        .join("; ");
    const followEmail = (kind: string, cookie = "") => {
      const delivery = deliveries.findLast((item) => item.kind === kind);
      assert.ok(delivery);
      return auth.handler(new Request(delivery.url, { headers: { Cookie: cookie } }));
    };

    await t.test(
      "failed credential insertion rolls back signup and remains retryable",
      async () => {
        await client.unsafe(`
        CREATE FUNCTION reject_account() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'injected account failure'; END $$;
        CREATE TRIGGER reject_account BEFORE INSERT ON account
        FOR EACH ROW EXECUTE FUNCTION reject_account();
      `);
        const body = { ...signup, email: "rollback@example.com" };
        const errorLog = t.mock.method(console, "error", () => {});
        try {
          assert.ok((await request("/sign-up/email", body)).status >= 400);
        } finally {
          errorLog.mock.restore();
        }
        await client.unsafe("DROP TRIGGER reject_account ON account");
        const [{ count }] =
          await client`SELECT count(*)::int AS count FROM "user" WHERE email = ${body.email}`;
        assert.equal(count, 0, "Failed signup must not leave an account without credentials");
        assert.equal((await request("/sign-up/email", body)).status, 200);
        const [account] =
          await client`SELECT a.id FROM account a JOIN "user" u ON a.user_id = u.id WHERE u.email = ${body.email}`;
        assert.ok(account);
      },
    );

    await t.test("invalid signup inputs and cross-origin requests are rejected", async () => {
      for (const input of [
        { name: " " },
        { name: "a".repeat(31) },
        { email: "invalid" },
        { password: "short" },
        { password: "a".repeat(129) },
        { callbackURL: "https://untrusted.example/" },
      ]) {
        assert.ok((await request("/sign-up/email", { ...signup, ...input })).status >= 400);
      }
      assert.equal(
        (await request("/sign-up/email", signup, "", "https://untrusted.example")).status,
        403,
      );
      assert.equal((await client`SELECT id FROM "user" WHERE email = ${signup.email}`).length, 0);
    });

    let cookie = "";
    await t.test(
      "signup requires verification and verification signs in at the invitation",
      async () => {
        assert.equal(
          (await request("/sign-up/email", { ...signup, callbackURL: "/g/invitation" })).status,
          200,
        );
        const unverified = await request("/sign-in/email", signup);
        assert.equal(unverified.status, 403);
        assert.equal((await unverified.json()).code, "EMAIL_NOT_VERIFIED");
        const verified = await followEmail("verify");
        assert.equal(verified.status, 302);
        assert.equal(verified.headers.get("location"), "/g/invitation");
        cookie = cookies(verified);
        assert.ok(cookie);
        assert.equal(
          (await (await request("/get-session", undefined, cookie)).json()).user.emailVerified,
          true,
        );
      },
    );

    await t.test(
      "signout invalidates the server session and remembered login sets a persistent cookie",
      async () => {
        assert.equal((await request("/sign-out", {}, cookie)).status, 200);
        assert.equal(await (await request("/get-session", undefined, cookie)).json(), null);
        assert.equal(
          (await request("/sign-in/email", { ...signup, password: "wrong-password" })).status,
          401,
        );
        const login = await request("/sign-in/email", { ...signup, rememberMe: true });
        assert.equal(login.status, 200);
        assert.match(login.headers.get("set-cookie") ?? "", /Max-Age=/i);
        cookie = cookies(login);
      },
    );

    await t.test("expired sessions and tampered session cookies are rejected", async () => {
      const login = await request("/sign-in/email", signup);
      const { token } = await login.json();
      await client`UPDATE session SET expires_at = now() - interval '1 minute' WHERE token = ${token}`;
      assert.equal(await (await request("/get-session", undefined, cookies(login))).json(), null);
      assert.equal(
        await (await request("/get-session", undefined, "better-auth.session_token=forged")).json(),
        null,
      );
    });

    await t.test(
      "password changes validate the current password and revoke other sessions",
      async () => {
        const otherLogin = await request("/sign-in/email", signup);
        assert.equal(
          (
            await request(
              "/change-password",
              {
                currentPassword: "wrong-password",
                newPassword: "updated-password",
                revokeOtherSessions: true,
              },
              cookie,
            )
          ).status,
          400,
        );
        const changed = await request(
          "/change-password",
          {
            currentPassword: signup.password,
            newPassword: "updated-password",
            revokeOtherSessions: true,
          },
          cookie,
        );
        assert.equal(changed.status, 200);
        cookie = cookies(changed);
        assert.ok(cookie);
        assert.equal(
          await (await request("/get-session", undefined, cookies(otherLogin))).json(),
          null,
        );
        assert.ok(await (await request("/get-session", undefined, cookie)).json());
      },
    );

    await t.test("unknown email reset requests do not reveal account existence", async () => {
      const before = deliveries.length;
      const response = await request("/request-password-reset", {
        email: "unknown@example.com",
        redirectTo: "/reset-password",
      });
      assert.equal(response.status, 200);
      assert.equal((await response.json()).status, true);
      assert.equal(deliveries.length, before);
    });

    await t.test(
      "password reset rolls back on failure, revokes sessions, changes credentials, and consumes its token",
      async () => {
        assert.equal(
          (
            await request("/request-password-reset", {
              email: signup.email,
              redirectTo: "/reset-password",
            })
          ).status,
          200,
        );
        const resetLink = await followEmail("reset");
        const token = new URL(
          resetLink.headers.get("location")!,
          "http://localhost:3000",
        ).searchParams.get("token");
        assert.ok(token);
        await client.unsafe(`
          CREATE TRIGGER reject_password BEFORE UPDATE ON account
          FOR EACH ROW EXECUTE FUNCTION reject_account();
        `);
        const errorLog = t.mock.method(console, "error", () => {});
        try {
          assert.equal(
            (await request("/reset-password", { token, newPassword: "changed-password" })).status,
            500,
          );
        } finally {
          errorLog.mock.restore();
          await client.unsafe("DROP TRIGGER reject_password ON account");
        }
        assert.ok(
          await (await request("/get-session", undefined, cookie)).json(),
          "Failed reset must preserve sessions and allow a retry",
        );
        assert.equal(
          (await request("/reset-password", { token, newPassword: "changed-password" })).status,
          200,
        );
        assert.equal(await (await request("/get-session", undefined, cookie)).json(), null);
        assert.equal(
          (await request("/reset-password", { token, newPassword: "another-password" })).status,
          400,
        );
        assert.equal((await request("/sign-in/email", signup)).status, 401);
        const login = await request("/sign-in/email", { ...signup, password: "changed-password" });
        assert.equal(login.status, 200);
        cookie = cookies(login);
      },
    );

    await t.test("server session renewal forwards the renewed cookie to SvelteKit", async () => {
      await client`
        UPDATE session SET expires_at = now() + interval '4 days',
          updated_at = now() - interval '3 days'
        WHERE user_id IN (SELECT id FROM "user" WHERE email = ${signup.email})
      `;
      cookieWrites.length = 0;
      const session = await auth.api.getSession({ headers: new Headers({ Cookie: cookie }) });
      assert.ok(session);
      assert.ok(cookieWrites.some((name) => name.endsWith("session_token")));
    });

    await t.test("changing email requires confirmation of both addresses", async () => {
      assert.equal(
        (
          await request(
            "/change-email",
            { newEmail: "changed@example.com", callbackURL: "/" },
            cookie,
          )
        ).status,
        200,
      );
      assert.equal(deliveries.findLast((item) => item.kind === "change")?.to, signup.email);
      assert.equal((await followEmail("change")).status, 302);
      assert.equal(
        deliveries.findLast((item) => item.kind === "verify")?.to,
        "changed@example.com",
      );
      assert.equal(
        (await (await request("/get-session", undefined, cookie)).json()).user.email,
        signup.email,
      );
      assert.equal((await followEmail("verify")).status, 302);
      assert.equal(
        (await (await request("/get-session", undefined, cookie)).json()).user.email,
        "changed@example.com",
      );
    });

    await t.test(
      "account deletion needs email confirmation and removes credentials and sessions",
      async () => {
        assert.equal(
          (await request("/delete-user", { callbackURL: "/goodbye" }, cookie)).status,
          200,
        );
        assert.equal(
          (await (await request("/get-session", undefined, cookie)).json()).user.email,
          "changed@example.com",
        );
        assert.equal((await followEmail("delete", cookie)).status, 302);
        assert.equal(await (await request("/get-session", undefined, cookie)).json(), null);
        assert.equal(
          (await client`SELECT id FROM "user" WHERE email = 'changed@example.com'`).length,
          0,
        );
        assert.equal(
          (
            await request("/sign-in/email", {
              email: "changed@example.com",
              password: "changed-password",
            })
          ).status,
          401,
        );
      },
    );
  },
);
