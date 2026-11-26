import { defineEnvVars } from "@sveltejs/kit/env";

export const variables = defineEnvVars({
  APP_URL: { static: true },
  DATABASE_URL: {},
  SMTP_HOST: {},
  SMTP_FROM: {},
  SMTP_USER: {},
  SMTP_PASSWORD: {},
});
