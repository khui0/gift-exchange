import { beforeEach, expect, test, vi } from "vitest";
import {
  sendChangeEmail,
  sendDeleteAccount,
  sendGroupNotification,
  sendResetPassword,
  sendVerifyEmail,
} from "../../src/lib/server/email.svelte.ts";

type Mail = { to: string; from: string; subject: string; html: string };
const { sendMail } = vi.hoisted(() => ({ sendMail: vi.fn<(mail: Mail) => Promise<void>>() }));

vi.mock("nodemailer", () => ({ default: { createTransport: () => ({ sendMail }) } }));
vi.mock("$app/env/private", () => ({
  SMTP_HOST: "smtp.example.com",
  SMTP_FROM: "sender@example.com",
  SMTP_USER: "test-user",
  SMTP_PASSWORD: "test-password",
}));

beforeEach(() => {
  sendMail.mockReset().mockResolvedValue(undefined);
});

const url = "https://example.com/confirm?token=secret&callbackURL=%2Fg%2Finvitation";
const cases = [
  {
    name: "verification",
    send: () => sendVerifyEmail("recipient@example.com", "Recipient", url),
    action: "Verify Email",
  },
  {
    name: "password reset",
    send: () => sendResetPassword("recipient@example.com", "Recipient", url),
    action: "Reset Password",
  },
  {
    name: "email change",
    send: () => sendChangeEmail("recipient@example.com", "Recipient", "new@example.com", url),
    action: "Change Email",
  },
  {
    name: "account deletion",
    send: () => sendDeleteAccount("recipient@example.com", "Recipient", url),
    action: "Delete Account",
  },
];

test.each(cases)(
  "$name email reaches the intended recipient with a working action link",
  async ({ send, action, name }) => {
    await send();
    expect(sendMail).toHaveBeenCalledTimes(1);
    const mail = sendMail.mock.calls[0][0];
    expect(mail.to).toBe("recipient@example.com");
    expect(mail.from).toBe("sender@example.com");
    expect(mail.subject).not.toBe("");
    expect(mail.html).toContain("Hi Recipient,");
    expect(mail.html).toContain(action);
    expect(mail.html.replaceAll("&amp;", "&")).toContain(`href="${url}"`);
    if (name === "email change") expect(mail.html).toContain("new@example.com");
  },
);

test.each(cases)("$name stays pending until SMTP accepts it", async ({ send }) => {
  const delivery = Promise.withResolvers<void>();
  sendMail.mockReturnValueOnce(delivery.promise);
  let finished = false;
  const sending = send().then(() => {
    finished = true;
  });
  try {
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledTimes(1));
    expect(finished).toBe(false);
  } finally {
    delivery.resolve();
    await sending;
  }
  expect(finished).toBe(true);
});

test.each(cases)("$name reports delivery failures to its caller", async ({ send }) => {
  const timeout = Object.assign(new Error("write ETIMEDOUT"), { code: "ETIMEDOUT" });
  sendMail.mockRejectedValueOnce(timeout);
  await expect(send()).rejects.toBe(timeout);
});

test("group notifications wait for slow delivery, report only successes, and address each member separately", async () => {
  const slow = Promise.withResolvers<void>();
  sendMail.mockImplementation(async ({ to }) => {
    if (to === "failed@example.com") throw new Error("SMTP timeout");
    if (to === "slow@example.com") await slow.promise;
  });
  let finished = false;
  const sending = sendGroupNotification(
    [
      { name: "Failed", email: "failed@example.com" },
      { name: "Fast", email: "fast@example.com" },
      { name: "Slow", email: "slow@example.com" },
    ],
    "Gift club",
    "https://example.com/g/club",
  ).then((result) => {
    finished = true;
    return result;
  });
  try {
    await vi.waitFor(() => expect(sendMail).toHaveBeenCalledTimes(3));
    expect(finished).toBe(false);
    const delivered = sendMail.mock.calls.map(([mail]) => mail);
    expect(delivered.map(({ to }) => to).sort()).toEqual([
      "failed@example.com",
      "fast@example.com",
      "slow@example.com",
    ]);
    for (const name of ["Failed", "Fast", "Slow"]) {
      const mail = delivered.find(({ to }) => to === `${name.toLowerCase()}@example.com`);
      expect(mail?.html).toContain(`Hi ${name},`);
      expect(mail?.html).toContain("Gift club");
      expect(mail?.html).toContain('href="https://example.com/g/club"');
    }
  } finally {
    slow.resolve();
  }
  expect((await sending).sort()).toEqual(["fast@example.com", "slow@example.com"]);
});

test("email templates escape user supplied text", async () => {
  await sendVerifyEmail("recipient@example.com", '<script>alert("name")</script>', url);
  const { html } = sendMail.mock.calls[0][0];
  expect(html).not.toContain('<script>alert("name")</script>');
  expect(html).toContain("&lt;script&gt;");
});
