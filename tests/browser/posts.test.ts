import { beforeEach, expect, test, vi } from "vitest";
import { render } from "vitest-browser-svelte";
import { refreshAll } from "$app/navigation";
import Posts from "../../src/routes/g/[code]/posts-list.svelte";
import Controls from "../../src/routes/g/[code]/controls-bar.svelte";
import { joinedGroup } from "./fixtures";

beforeEach(() => {
  vi.restoreAllMocks();
  vi.mocked(refreshAll).mockReset().mockResolvedValue(undefined);
});

function groupWithPost(isOwner: boolean, viewerId: string, authorId: string) {
  return joinedGroup({
    isOwner,
    self: { id: viewerId, name: "Viewer", message: "", wishlist: [] },
    posts: [
      {
        id: 42,
        userId: authorId,
        name: "Author",
        message: "A group announcement",
        pinned: false,
        editedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ],
  });
}

test.each([
  [true, "owner", "member"],
  [true, "owner", "owner"],
  [false, "member", "member"],
])(
  "deletion works through confirmation for owner=%s, viewer=%s, author=%s",
  async (isOwner, viewer, author) => {
    const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({}));
    const screen = await render(Posts, { joined: groupWithPost(isOwner, viewer, author) });
    await screen.getByRole("button", { name: "", exact: true }).click();
    await screen.getByRole("menu").getByRole("button", { name: "Delete", exact: true }).click();
    expect(fetch).not.toHaveBeenCalled();
    await screen.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
    await vi.waitFor(() => expect(refreshAll).toHaveBeenCalledTimes(1));
    const [path, options] = fetch.mock.calls[0];
    expect(path).toBe("/api/group/current/post");
    expect(options?.method).toBe("DELETE");
    expect(JSON.parse(String(options?.body))).toEqual({ id: 42 });
  },
);

test("ordinary members receive no moderation controls for another author's post", async () => {
  const screen = await render(Posts, { joined: groupWithPost(false, "member", "someone-else") });
  await expect.element(screen.getByText("A group announcement")).toBeVisible();
  await expect.element(screen.getByRole("menu")).not.toBeInTheDocument();
  await expect
    .element(screen.getByRole("button", { name: "Delete", exact: true }))
    .not.toBeInTheDocument();
});

test("a rejected deletion shows the server error and does not refresh the feed", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
    Response.json({ message: "You no longer belong to this group" }, { status: 403 }),
  );
  const screen = await render(Posts, { joined: groupWithPost(false, "member", "member") });
  await screen.getByRole("button", { name: "", exact: true }).click();
  await screen.getByRole("menu").getByRole("button", { name: "Delete", exact: true }).click();
  await screen.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect.element(screen.getByText("You no longer belong to this group")).toBeVisible();
  expect(refreshAll).not.toHaveBeenCalled();
});

test("an author can edit their message while owners of other people's posts only receive moderation actions", async () => {
  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({}));
  const screen = await render(Posts, { joined: groupWithPost(false, "member", "member") });
  await screen.getByRole("button", { name: "", exact: true }).click();
  await expect
    .element(screen.getByRole("menu").getByRole("button", { name: "Pin", exact: true }))
    .not.toBeInTheDocument();
  await screen.getByRole("menu").getByRole("button", { name: "Edit", exact: true }).click();
  const dialog = screen.getByRole("dialog");
  await expect
    .element(dialog.getByPlaceholder("What's on your mind?"))
    .toHaveValue("A group announcement");
  await dialog.getByPlaceholder("What's on your mind?").fill("An updated announcement");
  await dialog.getByRole("button", { name: "Save" }).click();
  await vi.waitFor(() => expect(refreshAll).toHaveBeenCalledTimes(1));
  const [path, options] = fetch.mock.calls[0];
  expect(path).toBe("/api/group/current/post");
  expect(options?.method).toBe("PATCH");
  expect(JSON.parse(String(options?.body))).toEqual({ id: 42, message: "An updated announcement" });

  await screen.rerender({ joined: groupWithPost(true, "owner", "member") });
  await screen.getByRole("button", { name: "", exact: true }).click();
  await expect
    .element(screen.getByRole("menu").getByRole("button", { name: "Edit", exact: true }))
    .not.toBeInTheDocument();
  await expect
    .element(screen.getByRole("menu").getByRole("button", { name: "Pin", exact: true }))
    .toBeVisible();
});

test("creating a post keeps the draft after server rejection and closes the dialog after success", async () => {
  const fetch = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({ message: "Post limit reached" }, { status: 409 }))
    .mockResolvedValueOnce(Response.json({}, { status: 201 }));
  const screen = await render(Controls, { joined: joinedGroup() });
  await screen.getByRole("button", { name: "Create Post" }).click();
  const dialog = screen.getByRole("dialog");
  const message = dialog.getByPlaceholder("What's on your mind?");
  await message.fill("Hello gift club");
  await dialog.getByRole("button", { name: "Post", exact: true }).click();
  await expect.element(dialog.getByText("Post limit reached")).toBeVisible();
  await expect.element(message).toHaveValue("Hello gift club");
  expect(refreshAll).not.toHaveBeenCalled();
  await dialog.getByRole("button", { name: "Post", exact: true }).click();
  await expect.element(screen.getByRole("dialog")).not.toBeInTheDocument();
  expect(refreshAll).toHaveBeenCalledTimes(1);
  const [path, options] = fetch.mock.calls[1];
  expect(path).toBe("/api/group/current/post");
  expect(options?.method).toBe("POST");
  expect(JSON.parse(String(options?.body))).toEqual({ message: "Hello gift club" });
});
