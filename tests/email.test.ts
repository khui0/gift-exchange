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

type EmailHelpers = Record<(typeof cases)[number][0], (...args: string[]) => Promise<void>>;

function loadEmailHelpers(sendMail: () => Promise<void>): EmailHelpers {
  const source = readFileSync(new URL("../src/lib/server/email.tsx", import.meta.url), "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
  const module = { exports: {} };
  const require = (name: string) => {
    if (name.startsWith("#lib/email/templates/")) return () => null;
    switch (name) {
      case "$app/env/private":
        return {
          SMTP_HOST: "smtp.example.com",
          SMTP_FROM: "sender@example.com",
          SMTP_USER: "test-user",
          SMTP_PASSWORD: "test-password",
        };
      case "react/jsx-runtime":
        return { jsx: () => null };
      case "@react-email/render":
        return { render: async () => "<html></html>" };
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
