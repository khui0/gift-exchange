import assert from "node:assert/strict";
import test from "node:test";
import { componentURL, render } from "./helpers/render-component.ts";

test("post menus offer deletion only for the post author, including for group owners", async () => {
  const { default: component } = await import(
    componentURL(new URL("../src/routes/g/[code]/posts-list.svelte", import.meta.url))
  );
  for (const [userId, mayDelete] of [
    ["member", false],
    ["owner", true],
  ] as const) {
    const html = render(component, {
      props: {
        joined: {
          isOwner: true,
          self: { id: "owner" },
          group: { code: "current" },
          posts: [
            {
              id: 1,
              userId,
              name: "Author",
              message: "A post",
              createdAt: new Date(),
              editedAt: null,
              pinned: false,
            },
          ],
        },
      },
    }).body;
    const feed = html.slice(0, html.indexOf("<dialog"));
    assert.equal(/>\s*Delete\s*</.test(feed), mayDelete);
  }
});
