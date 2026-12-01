import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { runInNewContext } from "node:vm";
import pLimit from "p-limit";
import ts from "typescript";

const cases = [
  ["sendVerifyEmail", ["recipient@example.com", "Recipient", "https://example.com/verify"]],
  ["sendResetPassword", ["recipient@example.com", "Recipient", "https://example.com/reset"]],
  [
    "sendChangeEmail",
    ["recipient@example.com", "Recipient", "new@example.com", "https://example.com/change"],
  ],
  ["sendDeleteAccount", ["recipient@example.com", "Recipient", "https://example.com/delete"]],
] as const;

type EmailHelpers = Record<(typeof cases)[number][0], (...args: string[]) => Promise<void>> & {
  sendGroupNotification: (
    recipients: { name: string; email: string }[],
    groupName: string,
    groupUrl: string,
  ) => Promise<string[]>;
};

function loadEmailHelpers(
  sendMail: (options: { to: string }) => Promise<void>,
  render: (
    component: unknown,
    options: { props: Record<string, string> },
  ) => Promise<string> = async () => "<html></html>",
): EmailHelpers {
  const source = readFileSync(
    new URL("../src/lib/server/email.svelte.ts", import.meta.url),
    "utf8",
  );
  const customCSS = readFileSync(new URL("../src/lib/emails/email.css", import.meta.url), "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const module = { exports: {} };
  const require = (name: string) => {
    if (name.startsWith("#lib/emails/") && name.endsWith(".svelte")) return name;
    switch (name) {
      case "$app/env/private":
        return {
          SMTP_HOST: "smtp.example.com",
          SMTP_FROM: "sender@example.com",
          SMTP_USER: "test-user",
          SMTP_PASSWORD: "test-password",
        };
      case "#lib/emails/email.css?raw":
        return customCSS;
      case "@better-svelte-email/server":
        return {
          Renderer: class {
            constructor(options: { customCSS: string }) {
              assert.equal(options.customCSS, customCSS);
            }

            render = render;
          },
        };
      case "nodemailer":
        return { createTransport: () => ({ sendMail }) };
      case "p-limit":
        return pLimit;
      default:
        throw new Error(`Unexpected test import: ${name}`);
    }
  };
  runInNewContext(code, { module, exports: module.exports, require, console });
  return module.exports as EmailHelpers;
}

for (const [name, args] of cases) {
  test(`${name} renders the Svelte template with its props`, async () => {
    let rendered = false;
    let delivered = false;
    const template = {
      sendVerifyEmail: "verify-email",
      sendResetPassword: "reset-password",
      sendChangeEmail: "change-email",
      sendDeleteAccount: "delete-account",
    }[name];
    const helpers = loadEmailHelpers(
      async () => {
        assert.equal(rendered, true);
        delivered = true;
      },
      async (component, { props }) => {
        assert.equal(component, `#lib/emails/${template}.svelte`);
        assert.equal(props.name, args[1]);
        assert.equal(props.url, args.at(-1));
        if (name === "sendChangeEmail") assert.equal(props.newEmail, args[2]);
        rendered = true;
        return "<html></html>";
      },
    );

    await helpers[name](...args);
    assert.equal(delivered, true);
  });

  test(`${name} waits for SMTP delivery`, async (t) => {
    const delivery = Promise.withResolvers<void>();
    const started = Promise.withResolvers<void>();
    t.after(() => delivery.resolve());
    const helpers = loadEmailHelpers(() => {
      started.resolve();
      return delivery.promise;
    });
    let finished = false;
    const sending = helpers[name](...args).then(() => {
      finished = true;
    });

    await started.promise;
    await setImmediate();
    assert.equal(finished, false, "The helper must stay pending until SMTP delivery finishes");

    delivery.resolve();
    await sending;
    assert.equal(finished, true);
  });

  test(`${name} propagates SMTP timeouts to its caller`, async () => {
    const delivery = Promise.withResolvers<void>();
    // Keep the broken implementation's detached rejection from escaping the test runner.
    void delivery.promise.catch(() => {});
    const helpers = loadEmailHelpers(() => delivery.promise);
    const timeout = Object.assign(new Error("write ETIMEDOUT"), { code: "ETIMEDOUT" });

    const rejected = assert.rejects(helpers[name](...args), timeout);
    delivery.reject(timeout);
    await rejected;
  });
}

test("group notifications wait for every delivery and report successful recipients after partial failure", async () => {
  const pending = Promise.withResolvers<void>();
  const delivered: string[] = [];
  const started = Promise.withResolvers<void>();
  const helpers = loadEmailHelpers(async ({ to }) => {
    if (to === "failed@example.com") throw new Error("SMTP timeout");
    if (to === "slow@example.com") {
      started.resolve();
      await pending.promise;
    }
    delivered.push(to);
  });
  let finished = false;
  const sending = helpers
    .sendGroupNotification(
      [
        { name: "Failed", email: "failed@example.com" },
        { name: "Fast", email: "fast@example.com" },
        { name: "Slow", email: "slow@example.com" },
      ],
      "Group",
      "https://example.com/group",
    )
    .then((result) => {
      finished = true;
      return result;
    });
  await started.promise;
  await setImmediate();
  assert.equal(finished, false);
  pending.resolve();
  assert.deepEqual(Array.from(await sending).sort(), ["fast@example.com", "slow@example.com"]);
  assert.deepEqual(delivered.sort(), ["fast@example.com", "slow@example.com"]);
});
