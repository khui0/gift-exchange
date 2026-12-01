import * as env from "$app/env/private";
import nodemailer from "nodemailer";
import pLimit from "p-limit";
import layoutStyles from "#lib/emails/email.css?raw";
import { Renderer } from "@better-svelte-email/server";
import VerifyEmail from "#lib/emails/verify-email.svelte";
import ResetPassword from "#lib/emails/reset-password.svelte";
import ChangeEmail from "#lib/emails/change-email.svelte";
import DeleteAccount from "#lib/emails/delete-account.svelte";
import MatchNotification from "#lib/emails/match-notification.svelte";

if (!env.SMTP_HOST) throw new Error("SMTP_HOST is not set");
if (!env.SMTP_FROM) throw new Error("SMTP_FROM is not set");
if (!env.SMTP_USER) throw new Error("SMTP_USER is not set");
if (!env.SMTP_PASSWORD) throw new Error("SMTP_PASSWORD is not set");

export const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: 587,
  secure: false,
  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 15_000,
  auth: {
    user: env.SMTP_USER,
    pass: env.SMTP_PASSWORD,
  },
});

const { render } = new Renderer({ customCSS: layoutStyles });

export async function sendVerifyEmail(to: string, name: string, url: string) {
  const html = await render(VerifyEmail, { props: { name, url } });

  await transporter.sendMail({
    from: env.SMTP_FROM,
    to,
    subject: "Verify your email address",
    html,
  });
}

export async function sendResetPassword(to: string, name: string, url: string) {
  const html = await render(ResetPassword, { props: { name, url } });

  await transporter.sendMail({
    from: env.SMTP_FROM,
    to,
    subject: "Reset your password",
    html,
  });
}

export async function sendChangeEmail(to: string, name: string, newEmail: string, url: string) {
  const html = await render(ChangeEmail, { props: { name, url, newEmail } });

  await transporter.sendMail({
    from: env.SMTP_FROM,
    to,
    subject: "Approve email address change",
    html,
  });
}

export async function sendDeleteAccount(to: string, name: string, url: string) {
  const html = await render(DeleteAccount, { props: { name, url } });

  await transporter.sendMail({
    from: env.SMTP_FROM,
    to,
    subject: "Confirm account deletion",
    html,
  });
}

export async function sendGroupNotification(
  recipients: { name: string; email: string }[],
  groupName: string,
  groupUrl: string,
) {
  const limit = pLimit(5);

  const results = await Promise.allSettled(
    recipients.map((user) =>
      limit(async () => {
        const html = await render(MatchNotification, {
          props: { name: user.name, groupUrl, groupName },
        });

        await transporter.sendMail({
          from: env.SMTP_FROM,
          to: user.email,
          subject: "Your recipient has been chosen!",
          html,
        });
      }),
    ),
  );

  return recipients
    .filter((_, index) => results[index].status === "fulfilled")
    .map((user) => user.email);
}
