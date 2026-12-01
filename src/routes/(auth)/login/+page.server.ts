import { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } from "$app/env/private";

export function load() {
  return {
    googleSignInEnabled: Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET),
  };
}
