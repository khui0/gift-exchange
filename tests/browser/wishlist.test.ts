import { beforeEach, expect, test, vi } from "vitest";
import { render } from "vitest-browser-svelte";
import Wishlist from "#lib/components/group/view-wishlist-modal.svelte";

beforeEach(() => {
  vi.restoreAllMocks();
});
const item = (name: string) => [
  { id: 1, name, url: "https://example.com/gift", notes: null, updatedAt: "2026-01-01T00:00:00Z" },
];

test("opening a wishlist shows loading, its items, and a working item link, then clears them for another member", async () => {
  const alice = Promise.withResolvers<Response>();
  const bob = Promise.withResolvers<Response>();
  const fetch = vi
    .spyOn(globalThis, "fetch")
    .mockReturnValueOnce(alice.promise)
    .mockReturnValueOnce(bob.promise);
  const screen = await render(Wishlist, { code: "current" });
  const first = screen.component.show("alice", "Alice");
  await expect.element(screen.getByRole("dialog")).toBeVisible();
  await expect.element(screen.getByText("Alice's wishlist")).toBeVisible();
  await expect.element(screen.getByLabelText("Loading wishlist")).toBeVisible();
  alice.resolve(Response.json(item("Alice's book")));
  await first;
  await expect.element(screen.getByText("Alice's book")).toBeVisible();
  await expect
    .element(screen.getByRole("link"))
    .toHaveAttribute("href", "https://example.com/gift");
  const second = screen.component.show("bob", "Bob");
  await expect.element(screen.getByText("Alice's book")).not.toBeInTheDocument();
  await expect.element(screen.getByLabelText("Loading wishlist")).toBeVisible();
  bob.resolve(Response.json([]));
  await second;
  await expect.element(screen.getByText("Nothing here")).toBeVisible();
  expect(fetch).toHaveBeenLastCalledWith("/api/group/current/wishlist?userId=bob", {
    method: "GET",
  });
});

test("a slow earlier response cannot replace the selected member's visible wishlist", async () => {
  const old = Promise.withResolvers<Response>();
  vi.spyOn(globalThis, "fetch")
    .mockReturnValueOnce(old.promise)
    .mockResolvedValueOnce(Response.json(item("Bob's book")));
  const screen = await render(Wishlist, { code: "current" });
  const first = screen.component.show("alice", "Alice");
  await screen.component.show("bob", "Bob");
  old.resolve(Response.json(item("Alice's book")));
  await first;
  await expect.element(screen.getByText("Bob's wishlist")).toBeVisible();
  await expect.element(screen.getByText("Bob's book")).toBeVisible();
  await expect.element(screen.getByText("Alice's book")).not.toBeInTheDocument();
});

for (const failure of ["HTTP", "network", "invalid JSON"] as const) {
  test(`${failure} failure is visible, stops loading, and clears on reopening`, async () => {
    const fetch = vi.spyOn(globalThis, "fetch");
    if (failure === "network") fetch.mockRejectedValueOnce(new TypeError("Offline"));
    else
      fetch.mockResolvedValueOnce(
        failure === "HTTP"
          ? Response.json({ message: "Membership expired" }, { status: 403 })
          : new Response("Not JSON"),
      );
    const screen = await render(Wishlist, { code: "current" });
    await screen.component.show("alice", "Alice");
    const message =
      failure === "HTTP" ? "Membership expired" : "Unable to load wishlist. Please try again.";
    await expect.element(screen.getByText(message)).toBeVisible();
    await expect.element(screen.getByLabelText("Loading wishlist")).not.toBeInTheDocument();
    fetch.mockResolvedValueOnce(Response.json(item("New book")));
    await screen.component.show("alice", "Alice");
    await expect.element(screen.getByText("New book")).toBeVisible();
    await expect.element(screen.getByText(message)).not.toBeInTheDocument();
  });

  test(`a stale ${failure} failure cannot interrupt or overwrite the current wishlist`, async () => {
    const old = Promise.withResolvers<Response>();
    const current = Promise.withResolvers<Response>();
    vi.spyOn(globalThis, "fetch")
      .mockReturnValueOnce(old.promise)
      .mockReturnValueOnce(current.promise);
    const screen = await render(Wishlist, { code: "current" });
    const first = screen.component.show("alice", "Alice");
    const second = screen.component.show("bob", "Bob");
    if (failure === "network") old.reject(new TypeError("Offline"));
    else
      old.resolve(
        failure === "HTTP"
          ? Response.json({ message: "Old error" }, { status: 403 })
          : new Response("Not JSON"),
      );
    await first;
    await expect.element(screen.getByText("Bob's wishlist")).toBeVisible();
    await expect.element(screen.getByLabelText("Loading wishlist")).toBeVisible();
    await expect.element(screen.getByText("Old error")).not.toBeInTheDocument();
    current.resolve(Response.json(item("Bob's book")));
    await second;
    await expect.element(screen.getByText("Bob's book")).toBeVisible();
  });
}

test("an error whose body finishes after a selection change cannot overwrite the new wishlist", async () => {
  let finishBody: (body: string) => void = () => {
    throw new Error("Response stream was not initialized");
  };
  const stream = new ReadableStream({
    start(controller) {
      finishBody = (body: string) => {
        controller.enqueue(new TextEncoder().encode(body));
        controller.close();
      };
    },
  });
  vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(new Response(stream, { status: 403 }))
    .mockResolvedValueOnce(Response.json(item("Bob's book")));
  const screen = await render(Wishlist, { code: "current" });
  const first = screen.component.show("alice", "Alice");
  await expect.element(screen.getByLabelText("Loading wishlist")).toBeVisible();
  await screen.component.show("bob", "Bob");
  finishBody(JSON.stringify({ message: "Old error" }));
  await first;
  await expect.element(screen.getByText("Bob's book")).toBeVisible();
  await expect.element(screen.getByText("Old error")).not.toBeInTheDocument();
});
