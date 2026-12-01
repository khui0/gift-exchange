import assert from "node:assert/strict";
import test from "node:test";
import { componentURL, render } from "./helpers/render-component.ts";

test("owners can delete any post and ordinary members see deletion only for their own posts", async () => {
  const { default: component } = await import(
    componentURL(new URL("../src/routes/g/[code]/posts-list.svelte", import.meta.url))
  );
  for (const [isOwner, viewerId, userId, mayDelete] of [
    [true, "owner", "member", true],
    [true, "owner", "owner", true],
    [false, "member", "member", true],
    [false, "member", "someone-else", false],
  ] as const) {
    const html = render(component, {
      props: {
        joined: {
          isOwner,
          self: { id: viewerId },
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
