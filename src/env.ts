import { defineEnvVars } from "@sveltejs/kit/env";

export const variables = defineEnvVars({
  APP_URL: { static: true },
  BETTER_AUTH_SECRET: {},
  BETTER_AUTH_TRUSTED_ORIGINS: { schema: (value) => value ?? "" },
  DATABASE_URL: {},
  SMTP_HOST: {},
  SMTP_FROM: {},
  SMTP_USER: {},
  SMTP_PASSWORD: {},
  GOOGLE_CLIENT_ID: { schema: (value) => value ?? "" },
  GOOGLE_CLIENT_SECRET: { schema: (value) => value ?? "" },
});
