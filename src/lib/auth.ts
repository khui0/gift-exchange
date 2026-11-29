import { db } from "#lib/server/db/index.js";
import { APIError, betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import {
  sendChangeEmail,
  sendDeleteAccount,
  sendResetPassword,
  sendVerifyEmail,
} from "./server/email";
import { createAuthMiddleware } from "better-auth/api";

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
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
    sendResetPassword: async ({ user, url }) => {
      await sendResetPassword(user.email, user.name, url);
    },
  },
  emailVerification: {
    sendVerificationEmail: async ({ user, url }) => {
      await sendVerifyEmail(user.email, user.name, url);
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

      if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 50) {
        throw new APIError("BAD_REQUEST", {
          message: "Display name must be between 2 and 50 characters.",
        });
      }
    }),
  },
});
