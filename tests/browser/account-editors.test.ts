import { beforeEach, expect, test, vi } from "vitest";
import { render } from "vitest-browser-svelte";
import { writable } from "svelte/store";
import ChangeEmail from "#lib/components/auth/change-email.svelte";
import ChangeName from "#lib/components/auth/change-username.svelte";

const authClient = vi.hoisted(() => ({
  useSession: vi.fn(),
  changeEmail: vi.fn(),
  updateUser: vi.fn(),
}));
vi.mock("#lib/auth-client.js", () => ({ authClient }));
beforeEach(() => {
  vi.resetAllMocks();
});

for (const { name, component, placeholder, button, property } of [
  {
    name: "email",
    component: ChangeEmail,
    placeholder: "New Email",
    button: "Set new email",
    property: "email",
  },
  {
    name: "display name",
    component: ChangeName,
    placeholder: "Your name",
    button: "Set new display name",
    property: "name",
  },
] as const) {
  test(`${name} follows session updates until edited, then preserves the draft and cleans up on unmount`, async () => {
    let subscribed = false;
    const session = writable({ data: { user: { [property]: "Original" } } }, () => {
      subscribed = true;
      return () => {
        subscribed = false;
      };
    });
    authClient.useSession.mockReturnValue(session);
    const screen = await render(component);
    const input = screen.getByPlaceholder(placeholder);
    await expect.element(input).toHaveValue("Original");
    expect(subscribed).toBe(true);
    session.set({ data: { user: { [property]: "Remote change" } } });
    await expect.element(input).toHaveValue("Remote change");
    await input.fill("Unsaved draft");
    session.set({ data: { user: { [property]: "Another change" } } });
    await expect.element(input).toHaveValue("Unsaved draft");
    await screen.unmount();
    expect(subscribed).toBe(false);
  });

  test(`${name} submission reports a network failure and can be retried`, async () => {
    const session = writable({ data: { user: { [property]: "original@example.com" } } });
    authClient.useSession.mockReturnValue(session);
    const update = property === "email" ? authClient.changeEmail : authClient.updateUser;
    update.mockRejectedValueOnce(new TypeError("Offline")).mockResolvedValueOnce({});
    const screen = await render(component);
    await screen
      .getByPlaceholder(placeholder)
      .fill(property === "email" ? "new@example.com" : "New name");
    await screen.getByRole("button", { name: button }).click();
    await expect
      .element(
        screen.getByText(
          property === "email"
            ? "Unable to change your email."
            : "Unable to change your display name.",
        ),
      )
      .toBeVisible();
    await screen.getByRole("button", { name: button }).click();
    await expect
      .element(
        screen.getByText(
          property === "email" ? "Check your inbox to confirm the change." : "Display name changed",
          { exact: false },
        ),
      )
      .toBeVisible();
    expect(update).toHaveBeenLastCalledWith(
      property === "email"
        ? { newEmail: "new@example.com", callbackURL: "/" }
        : { name: "New name" },
    );
  });
}
