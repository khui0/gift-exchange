import { beforeEach, expect, test, vi } from "vitest";
import { render } from "vitest-browser-svelte";
import { goto } from "$app/navigation";
import CreateGroup from "../../src/routes/create/+page.svelte";

beforeEach(() => {
  vi.restoreAllMocks();
  vi.mocked(goto).mockReset().mockResolvedValue(undefined);
});

test("creation shows server failures, prevents duplicate requests, and sends the entered details on retry", async () => {
  const pending = Promise.withResolvers<Response>();
  const fetch = vi.spyOn(globalThis, "fetch").mockReturnValueOnce(pending.promise);
  const screen = await render(CreateGroup);
  await screen.getByPlaceholder("Name your group").fill("Gift club");
  await screen.getByPlaceholder("Describe this group").fill("Our winter exchange");
  const create = screen.getByRole("button", { name: "Create", exact: true });
  await create.click();
  await expect.element(create).toBeDisabled();
  expect(fetch).toHaveBeenCalledTimes(1);
  pending.resolve(Response.json({ message: "Group limit reached" }, { status: 403 }));
  await expect.element(screen.getByText("Group limit reached")).toBeVisible();
  expect(goto).not.toHaveBeenCalled();

  fetch.mockResolvedValueOnce(Response.json({ code: "newgroup" }, { status: 201 }));
  await create.click();
  await vi.waitFor(() => expect(goto).toHaveBeenCalledWith("/g/newgroup"));
  const [path, options] = fetch.mock.calls[1];
  expect(path).toBe("/api/group");
  expect(options?.method).toBe("POST");
  expect(JSON.parse(String(options?.body))).toEqual({
    name: "Gift club",
    description: "Our winter exchange",
    pattern: 1,
  });
});

test("a navigation failure retries opening the committed group instead of creating a duplicate", async () => {
  const fetch = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(Response.json({ code: "newgroup" }, { status: 201 }));
  vi.mocked(goto).mockRejectedValueOnce(new Error("Navigation failed"));
  const screen = await render(CreateGroup);
  await screen.getByPlaceholder("Name your group").fill("Gift club");
  await screen.getByPlaceholder("Describe this group").fill("Our winter exchange");
  const create = screen.getByRole("button", { name: "Create", exact: true });
  await create.click();
  await expect
    .element(
      screen.getByText("Your group was created, but could not be opened. Try again to open it."),
    )
    .toBeVisible();
  await create.click();
  await vi.waitFor(() => expect(goto).toHaveBeenCalledTimes(2));
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(goto).toHaveBeenLastCalledWith("/g/newgroup");
});

test.each(["network", "invalid JSON"])(
  "creation recovers from %s failures without navigating",
  async (failure) => {
    const fetch = vi.spyOn(globalThis, "fetch");
    if (failure === "network") fetch.mockRejectedValueOnce(new TypeError("Offline"));
    else fetch.mockResolvedValueOnce(new Response("Not JSON", { status: 502 }));
    const screen = await render(CreateGroup);
    await screen.getByPlaceholder("Name your group").fill("Gift club");
    await screen.getByPlaceholder("Describe this group").fill("Our winter exchange");
    await screen.getByRole("button", { name: "Create", exact: true }).click();
    await expect
      .element(screen.getByText("Unable to create group. Please try again."))
      .toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Create", exact: true })).toBeEnabled();
    expect(goto).not.toHaveBeenCalled();
  },
);
