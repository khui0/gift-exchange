import { building } from "$app/env";
import { auth } from "#lib/auth.js";
import { themeName } from "#lib/theme.ts";
import { svelteKitHandler } from "better-auth/svelte-kit";
import type { Handle } from "@sveltejs/kit/hooks";

export const handle: Handle = async ({ event, resolve }) => {
  const session = await auth.api.getSession({
    headers: event.request.headers,
  });

  if (session) {
    event.locals.session = session.session;
    event.locals.user = session.user;
  }

  let theme = event.cookies.get("theme");

  if (!theme || !(theme in themeName)) {
    theme = "light";
  }

  return svelteKitHandler({
    event,
    auth,
    building,
    resolve: (event) =>
      resolve(event, {
        transformPageChunk: ({ html }) =>
          html.replace('data-theme=""', `data-theme="${themeName[theme as "light" | "dark"]}"`),
      }),
  });
};
