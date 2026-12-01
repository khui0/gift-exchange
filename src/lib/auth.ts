import { db } from "#lib/server/db/index.js";
import { dev } from "$app/env";
import {
  APP_URL,
  BETTER_AUTH_SECRET,
  BETTER_AUTH_TRUSTED_ORIGINS,
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
} from "$app/env/private";
import { getRequestEvent } from "$app/server";
import { APIError, betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { sendChangeEmail, sendDeleteAccount, sendResetPassword } from "#lib/server/email.svelte.ts";
import { createAuthMiddleware } from "better-auth/api";
import { sendVerificationEmailWithCooldown } from "./server/verification";
import { sveltekitCookies } from "better-auth/svelte-kit";

export const auth = betterAuth({
  baseURL:
    dev && BETTER_AUTH_TRUSTED_ORIGINS
      ? {
          allowedHosts: [
            new URL(APP_URL).host,
            ...BETTER_AUTH_TRUSTED_ORIGINS.split(",")
              .map((origin) => origin.trim())
              .filter(Boolean)
              .map((origin) => new URL(origin).host),
          ],
          fallback: APP_URL,
        }
      : APP_URL,
  secret: BETTER_AUTH_SECRET,
  socialProviders: {
    google: {
      prompt: "select_account",
      clientId: GOOGLE_CLIENT_ID,
      clientSecret: GOOGLE_CLIENT_SECRET,
    },
  },
  database: drizzleAdapter(db, {
    provider: "pg",
    transaction: true,
  }),
  user: {
    changeEmail: {
      enabled: true,
      sendChangeEmailConfirmation: async ({ user, newEmail, url }) => {
        await sendChangeEmail(user.email, user.name, newEmail, url);
      },
    },
    deleteUser: {
      enabled: true,
      sendDeleteAccountVerification: async ({ user, url }) => {
        await sendDeleteAccount(user.email, user.name, url);
      },
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    revokeSessionsOnPasswordReset: true,
    onExistingUserSignUp: async ({ user }, request): Promise<void> => {
      if (user.emailVerified) return;

      const body = request ? await request.json() : undefined;
      await auth.api.sendVerificationEmail({
        body: { email: user.email, callbackURL: body?.callbackURL ?? "/" },
      });
    },
    sendResetPassword: async ({ user, url }) => {
      await sendResetPassword(user.email, user.name, url);
    },
  },
  emailVerification: {
    sendVerificationEmail: async ({ user, url }) => {
      await sendVerificationEmailWithCooldown(user, url);
    },
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-up/email" && ctx.path !== "/update-user") {
        return;
      }

      const name = ctx.body?.name;

      // Allow updates that don't change the name.
      if (ctx.path === "/update-user" && name === undefined) {
        return;
      }

      if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 30) {
        throw new APIError("BAD_REQUEST", {
          message: "Display name must be between 2 and 30 characters.",
        });
      }
    }),
  },
  plugins: [sveltekitCookies(getRequestEvent)],
});
