import { beforeEach, expect, test, vi } from "vitest";
import { render } from "vitest-browser-svelte";
import { goto, refreshAll } from "$app/navigation";
import Controls from "../../src/routes/g/[code]/controls-bar.svelte";
import Alerts from "../../src/routes/g/[code]/group-alerts.svelte";
import { joinedGroup } from "./fixtures";

beforeEach(() => {
  vi.restoreAllMocks();
  vi.mocked(refreshAll).mockReset().mockResolvedValue(undefined);
  vi.mocked(goto).mockReset().mockResolvedValue(undefined);
});

test("generating matches requires confirmation, blocks repeat submissions, and reports committed email warnings", async () => {
  const pending = Promise.withResolvers<Response>();
  const fetch = vi.spyOn(globalThis, "fetch").mockReturnValueOnce(pending.promise);
  const screen = await render(Controls, { joined: joinedGroup() });
  const generate = screen.getByRole("button", { name: "Generate Matches", exact: true });
  await generate.click();
  expect(fetch).not.toHaveBeenCalled();
  await screen.getByRole("dialog").getByRole("button", { name: "Generate", exact: true }).click();
  await expect.element(generate).toBeDisabled();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledWith("/api/group/current/match", { method: "POST" });
  pending.resolve(
    Response.json({ warning: "Matches saved, but some emails failed" }, { status: 201 }),
  );
  await expect.element(screen.getByText("Matches saved, but some emails failed")).toBeVisible();
  expect(refreshAll).toHaveBeenCalledTimes(1);
  await expect.element(generate).toBeEnabled();
});

test("cancelling generation makes no request, and a rejected generation stays retryable", async () => {
  const fetch = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      Response.json({ message: "Restrictions prevent a draw" }, { status: 400 }),
    );
  const screen = await render(Controls, { joined: joinedGroup() });
  const generate = screen.getByRole("button", { name: "Generate Matches", exact: true });
  await generate.click();
  await screen.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  expect(fetch).not.toHaveBeenCalled();
  await generate.click();
  await screen.getByRole("dialog").getByRole("button", { name: "Generate", exact: true }).click();
  await expect.element(screen.getByText("Restrictions prevent a draw")).toBeVisible();
  expect(refreshAll).not.toHaveBeenCalled();
  await expect.element(generate).toBeEnabled();
});

test("notification retry uses the existing draw and refreshes it", async () => {
  const joined = joinedGroup();
  joined.group.closed = true;
  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({}));
  const screen = await render(Controls, { joined });
  await screen.getByRole("button", { name: "Manage Group" }).click();
  await screen.getByRole("button", { name: "Retry Notifications" }).click();
  await expect.element(screen.getByText("Action completed")).toBeVisible();
  expect(fetch).toHaveBeenCalledWith("/api/group/current/match", { method: "PATCH" });
  expect(refreshAll).toHaveBeenCalledTimes(1);
});

test("ordinary members do not receive owner controls and archived groups disable creation", async () => {
  const screen = await render(Controls, {
    joined: joinedGroup({ isOwner: false, archived: true }),
  });
  await expect
    .element(screen.getByRole("button", { name: "Generate Matches" }))
    .not.toBeInTheDocument();
  await expect
    .element(screen.getByRole("button", { name: "Manage Group" }))
    .not.toBeInTheDocument();
  await expect.element(screen.getByRole("button", { name: "Create Post" })).toBeDisabled();
  await expect
    .element(screen.getByRole("button", { name: "Wishlist", exact: true }))
    .toBeDisabled();
});

test("members can leave before matches are picked", async () => {
  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({}));
  const joined = joinedGroup({ isOwner: false });
  const screen = await render(Controls, { joined });
  await screen.getByRole("button", { name: "Leave Group" }).click();
  expect(fetch).not.toHaveBeenCalled();
  await screen.getByRole("dialog").getByRole("button", { name: "Leave", exact: true }).click();
  await expect.element(screen.getByText("Action completed")).toBeVisible();
  expect(fetch).toHaveBeenCalledWith("/api/group/current/user", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userId: joined.self.id }),
  });
  expect(refreshAll).toHaveBeenCalledTimes(1);
});

test("the leave button stays visible but disabled after matches are picked", async () => {
  const joined = joinedGroup({ isOwner: false });
  joined.group.closed = true;
  const screen = await render(Controls, { joined });
  const leave = screen.getByRole("button", { name: "Leave Group" });
  await expect.element(leave).toBeVisible();
  await expect.element(leave).toBeDisabled();
});

test("archived groups keep the results action working alongside the owner warning", async () => {
  const joined = joinedGroup({
    archived: true,
    match: { id: "member", name: "Member", message: "A book", updatedAt: new Date() },
  });
  joined.group.owner = null;
  joined.group.closed = true;
  const show = vi.fn();
  const screen = await render(Alerts, { joined, resultsModal: { show, close: vi.fn() } });
  await expect
    .element(screen.getByText("This group does not have an owner", { exact: false }))
    .toBeVisible();
  await screen.getByRole("button", { name: "View Results" }).click();
  expect(show).toHaveBeenCalledTimes(1);
  await expect
    .element(screen.getByText("You haven't set a message", { exact: false }))
    .not.toBeInTheDocument();
});

test.each(["network", "invalid JSON"])(
  "failed generation reports a %s error without refreshing",
  async (failure) => {
    const fetch = vi.spyOn(globalThis, "fetch");
    if (failure === "network") fetch.mockRejectedValueOnce(new TypeError("Offline"));
    else fetch.mockResolvedValueOnce(new Response("Not JSON", { status: 502 }));
    const screen = await render(Controls, { joined: joinedGroup() });
    await screen.getByRole("button", { name: "Generate Matches", exact: true }).click();
    await screen.getByRole("dialog").getByRole("button", { name: "Generate", exact: true }).click();
    await expect
      .element(screen.getByText("Unable to complete this action. Please try again."))
      .toBeVisible();
    expect(refreshAll).not.toHaveBeenCalled();
    await expect
      .element(screen.getByRole("button", { name: "Generate Matches", exact: true }))
      .toBeEnabled();
  },
);

test("a rejected group deletion keeps the user on the group, and a successful retry leaves it", async () => {
  const fetch = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      Response.json({ message: "Only owners can delete this group" }, { status: 403 }),
    )
    .mockResolvedValueOnce(Response.json({}));
  const screen = await render(Controls, { joined: joinedGroup() });
  for (let attempt = 0; attempt < 2; attempt++) {
    await screen.getByRole("button", { name: "Manage Group" }).click();
    await screen.getByRole("button", { name: "Delete Group", exact: true }).click();
    await screen.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
    if (attempt === 0) {
      await expect.element(screen.getByText("Only owners can delete this group")).toBeVisible();
      expect(goto).not.toHaveBeenCalled();
    }
  }
  await vi.waitFor(() => expect(goto).toHaveBeenCalledWith("/"));
  expect(fetch).toHaveBeenLastCalledWith("/api/group/current", { method: "DELETE" });
});
