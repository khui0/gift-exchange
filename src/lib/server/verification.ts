import { randomUUID } from "node:crypto";
import { APIError } from "better-auth";
import { and, eq, lte } from "drizzle-orm";
import { db } from "#lib/server/db/index.js";
import { verification } from "#lib/server/db/schema.js";
import { sendVerifyEmail } from "./email.svelte";

export async function sendVerificationEmailWithCooldown(
  user: { id: string; email: string; name: string },
  url: string,
) {
  const now = new Date();
  const id = `email-verification-cooldown:${user.id}`;
  const value = randomUUID();
  // Reserve the send across server instances, including while SMTP is pending.
  // An abandoned reservation expires after five minutes.
  const expiresAt = new Date(now.getTime() + 5 * 60_000);
  const [reservation] = await db
    .insert(verification)
    .values({ id, identifier: id, value, expiresAt, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: verification.id,
      set: { value, expiresAt, updatedAt: now },
      setWhere: lte(verification.expiresAt, now),
    })
    .returning({ id: verification.id });

  if (!reservation) {
    throw new APIError("TOO_MANY_REQUESTS", {
      code: "VERIFICATION_EMAIL_COOLDOWN",
      message: "Please wait a minute before requesting another verification email.",
    });
  }

  const ownsReservation = and(eq(verification.id, id), eq(verification.value, value));
  try {
    await sendVerifyEmail(user.email, user.name, url);
  } catch (error) {
    await db.delete(verification).where(ownsReservation);
    throw error;
  }

  const sentAt = new Date();
  await db
    .update(verification)
    .set({ expiresAt: new Date(sentAt.getTime() + 60_000), updatedAt: sentAt })
    .where(ownsReservation);
}
