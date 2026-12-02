import { beforeEach, expect, test, vi } from "vitest";
import { render } from "vitest-browser-svelte";
import { userEvent } from "vitest/browser";
import { createDemoData } from "#lib/demo/data.ts";
import { buildDemoData } from "#lib/demo/build.ts";
import DemoGroup from "./demo-group.svelte";
import GroupsList from "../../src/routes/groups-list.svelte";

const { demoGroups, groups, wishlists } = createDemoData();

beforeEach(() => {
  vi.restoreAllMocks();
});

function editableGroup() {
  const {
    demoGroups: [joined],
  } = buildDemoData({
    people: { viewer: "Viewer", friend: "Friend" },
    viewer: "viewer",
    groups: [
      {
        code: "interaction-test",
        name: "Test exchange",
        description: "Test group",
        updatedAgo: {},
        owner: "viewer",
        members: {
          viewer: { wishlist: [{ name: "A test gift" }] },
          friend: {},
        },
        exclusions: [["viewer", "friend"]],
      },
    ],
  });
  return joined;
}

test("demo dashboard links both fixture groups to demo routes", async () => {
  const screen = await render(GroupsList, { groups, demo: true });
  for (const group of groups) {
    await expect
      .element(screen.getByRole("link", { name: group.name, exact: false }))
      .toHaveAttribute("href", `/demo/g/${group.code}`);
  }
});

test("generation opens its real confirmation but cannot submit", async () => {
  const fetch = vi.spyOn(globalThis, "fetch");
  const screen = await render(DemoGroup, { joined: editableGroup() });
  await screen.getByRole("button", { name: "Generate Matches", exact: true }).click();
  const dialog = screen.getByRole("dialog");
  await expect
    .element(dialog.getByRole("button", { name: "Generate", exact: true }))
    .toBeDisabled();
  await expect.element(dialog.getByText(/demo.*read.only/i)).toBeVisible();
  expect(fetch).not.toHaveBeenCalled();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect.element(screen.getByRole("dialog")).not.toBeInTheDocument();
});

test("post drafts are editable, cannot submit, and reset when reopened", async () => {
  const fetch = vi.spyOn(globalThis, "fetch");
  const screen = await render(DemoGroup, { joined: editableGroup() });
  await screen.getByRole("button", { name: "Create Post", exact: true }).click();
  let dialog = screen.getByRole("dialog");
  await dialog.getByPlaceholder("What's on your mind?").fill("A temporary draft");
  await expect.element(dialog.getByRole("button", { name: "Post", exact: true })).toBeDisabled();
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await screen.getByRole("button", { name: "Create Post", exact: true }).click();
  dialog = screen.getByRole("dialog");
  await expect.element(dialog.getByPlaceholder("What's on your mind?")).toHaveValue("");
  expect(fetch).not.toHaveBeenCalled();
});

test("own wishlist permits opening add and edit forms without allowing writes", async () => {
  const fetch = vi.spyOn(globalThis, "fetch");
  const joined = editableGroup();
  const [item] = joined.self.wishlist;
  expect(item).toBeDefined();
  const screen = await render(DemoGroup, { joined });
  await screen.getByRole("button", { name: "Wishlist", exact: true }).click();
  await screen.getByRole("dialog").getByRole("button", { name: "Add Item", exact: true }).click();
  const add = screen.getByRole("dialog", { name: "Add item", exact: true });
  await add.getByPlaceholder("Name", { exact: true }).fill("A temporary item");
  await userEvent.keyboard("{Enter}");
  await expect.element(add.getByRole("button", { name: "Add", exact: true })).toBeDisabled();
  await add.getByRole("button", { name: "Close", exact: true }).click();
  const wishlist = screen.getByRole("dialog");
  await wishlist
    .getByRole("listitem")
    .filter({ hasText: item.name })
    .getByRole("button", { name: "", exact: true })
    .click();
  await screen.getByRole("menu").getByRole("button", { name: "Edit", exact: true }).click();
  const edit = screen.getByRole("dialog", { name: "Edit item", exact: true });
  await expect.element(edit.getByPlaceholder("Name", { exact: true })).toHaveValue(item.name);
  await expect.element(edit.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  expect(fetch).not.toHaveBeenCalled();
});

test("an empty demo wishlist can open the add form without allowing writes", async () => {
  const fetch = vi.spyOn(globalThis, "fetch");
  const joined = editableGroup();
  joined.self.wishlist = [];
  const screen = await render(DemoGroup, { joined });
  await screen.getByRole("button", { name: "Wishlist", exact: true }).click();
  const wishlist = screen.getByRole("dialog", { name: "Your wishlist", exact: true });
  await expect.element(wishlist.getByRole("listitem")).not.toBeInTheDocument();
  await wishlist.getByRole("button", { name: "Add Item", exact: true }).click();
  const add = screen.getByRole("dialog", { name: "Add item", exact: true });
  await add.getByPlaceholder("Name", { exact: true }).fill("A temporary item");
  await expect.element(add.getByRole("button", { name: "Add", exact: true })).toBeDisabled();
  expect(fetch).not.toHaveBeenCalled();
});

test("completed group reveals the fixture match and their wishlist without fetching", async () => {
  const fetch = vi.spyOn(globalThis, "fetch");
  const joined = demoGroups.find(({ group, match }) => group.closed && match !== null);
  if (!joined?.match) throw new Error("Demo fixtures must include a completed group with a match.");
  const match = joined.match;
  const [item] = wishlists[joined.group.code][match.id];
  expect(item).toBeDefined();
  const screen = await render(DemoGroup, { joined });
  await screen.getByRole("button", { name: "View Results", exact: true }).click();
  await expect
    .element(screen.getByRole("dialog").getByText(match.name, { exact: true }))
    .toBeVisible();
  await screen.getByRole("button", { name: "Need inspiration?", exact: true }).click();
  await expect
    .element(
      screen
        .getByRole("dialog", { name: `${match.name}'s wishlist`, exact: true })
        .getByText(item.name, { exact: true }),
    )
    .toBeVisible();
  expect(fetch).not.toHaveBeenCalled();
});

test("group editing and deletion stop at their final actions", async () => {
  const fetch = vi.spyOn(globalThis, "fetch");
  const screen = await render(DemoGroup, { joined: editableGroup() });
  await screen.getByRole("button", { name: "Manage Group", exact: true }).click();
  await screen.getByRole("button", { name: "Edit Details", exact: true }).click();
  const edit = screen.getByRole("dialog", { name: "Edit group", exact: true });
  await edit.getByPlaceholder("Name", { exact: true }).fill("A temporary name");
  await expect.element(edit.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await edit.getByRole("button", { name: "Close", exact: true }).click();
  await screen.getByRole("button", { name: "Manage Group", exact: true }).click();
  await screen.getByRole("button", { name: "Delete Group", exact: true }).click();
  await expect
    .element(screen.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }))
    .toBeDisabled();
  expect(fetch).not.toHaveBeenCalled();
});

test("exclusion drafts reset on reopen without changing the fixture", async () => {
  const fetch = vi.spyOn(globalThis, "fetch");
  const joined = editableGroup();
  const recipient = joined.members.find((member) =>
    joined.restrictions?.has(`${joined.self.id}->${member.id}`),
  );
  if (!recipient) throw new Error("The open demo group must include an excluded recipient.");
  const screen = await render(DemoGroup, { joined });
  const self = screen.getByRole("listitem").filter({ hasText: "Edit Message" });
  await self.getByRole("button", { name: "", exact: true }).click();
  await screen.getByRole("button", { name: "Exclude Recipients", exact: true }).click();
  let dialog = screen.getByRole("dialog", { name: "Exclude recipients", exact: true });
  await expect
    .element(dialog.getByRole("checkbox", { name: recipient.name, exact: true }))
    .not.toBeChecked();
  await dialog.getByRole("checkbox", { name: recipient.name, exact: true }).click();
  await expect
    .element(dialog.getByRole("checkbox", { name: recipient.name, exact: true }))
    .toBeChecked();
  await expect.element(dialog.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await self.getByRole("button", { name: "", exact: true }).click();
  await screen.getByRole("button", { name: "Exclude Recipients", exact: true }).click();
  dialog = screen.getByRole("dialog", { name: "Exclude recipients", exact: true });
  await expect
    .element(dialog.getByRole("checkbox", { name: recipient.name, exact: true }))
    .not.toBeChecked();
  expect(fetch).not.toHaveBeenCalled();
});
