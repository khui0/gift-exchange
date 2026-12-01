import { beforeEach, expect, test, vi } from "vitest";
import { render } from "vitest-browser-svelte";
import { page } from "$app/state";
import Register from "../../src/routes/(auth)/register/+page.svelte";
import ResetPassword from "../../src/routes/(auth)/reset-password/+page.svelte";
import Login from "../../src/routes/(auth)/login/+page.svelte";

const authClient = vi.hoisted(() => ({
  signIn: { email: vi.fn(), social: vi.fn() },
  signUp: { email: vi.fn() },
  sendVerificationEmail: vi.fn(),
  requestPasswordReset: vi.fn(),
  resetPassword: vi.fn(),
}));
vi.mock("#lib/auth-client.js", () => ({ authClient }));

beforeEach(() => {
  vi.resetAllMocks();
  page.url = new URL("https://example.com/login?code=invitation");
});

test("login shows a failed request and lets the user retry with the invitation intact", async () => {
  const request = Promise.withResolvers<never>();
  authClient.signIn.email.mockReturnValueOnce(request.promise);
  const screen = await render(Login, {
    params: {},
    form: null,
    data: { googleSignInEnabled: false },
  });
  await screen.getByPlaceholder("Email", { exact: true }).fill("User@example.com");
  await screen.getByPlaceholder("Password", { exact: true }).fill("test-password");
  await screen.getByRole("checkbox", { name: "Remember me" }).click();
  const submit = screen.getByRole("button", { name: "Sign In", exact: true });
  await submit.click();
  await expect.element(submit).toBeDisabled();
  expect(authClient.signIn.email).toHaveBeenCalledWith(
    expect.objectContaining({
      email: "User@example.com",
      password: "test-password",
      callbackURL: "/g/invitation",
      rememberMe: true,
    }),
  );
  request.reject(new TypeError("Network unavailable"));
  await expect.element(screen.getByText("Unable to sign in. Please try again.")).toBeVisible();
  await expect.element(submit).toBeEnabled();
  authClient.signIn.email.mockResolvedValueOnce({ data: null, error: null });
  await submit.click();
  await expect.element(submit).toBeEnabled();
  expect(authClient.signIn.email).toHaveBeenCalledTimes(2);
});

test("required login fields prevent empty or malformed credentials from reaching authentication", async () => {
  const screen = await render(Login, {
    params: {},
    form: null,
    data: { googleSignInEnabled: false },
  });
  const submit = screen.getByRole("button", { name: "Sign In", exact: true });
  await submit.click();
  expect(authClient.signIn.email).not.toHaveBeenCalled();
  await screen.getByPlaceholder("Email", { exact: true }).fill("not-an-email");
  await screen.getByPlaceholder("Password", { exact: true }).fill("test-password");
  await submit.click();
  expect(authClient.signIn.email).not.toHaveBeenCalled();
});

test("Google sign-in is disabled when unconfigured, and enabled sign-in preserves encoded invitations", async () => {
  const screen = await render(Login, {
    params: {},
    form: null,
    data: { googleSignInEnabled: false },
  });
  const google = screen.getByRole("button", { name: "Sign in with Google" });
  await expect.element(google).toBeDisabled();
  expect(authClient.signIn.social).not.toHaveBeenCalled();
  page.url = new URL("https://example.com/login?code=a%2Fb%20%3F");
  await screen.rerender({ data: { googleSignInEnabled: true } });
  authClient.signIn.social.mockResolvedValueOnce({ error: { message: "Google unavailable" } });
  await google.click();
  await expect.element(screen.getByText("Google unavailable")).toBeVisible();
  expect(authClient.signIn.social).toHaveBeenCalledWith(
    expect.objectContaining({
      provider: "google",
      callbackURL: "/g/a%2Fb%20%3F",
    }),
  );
});

test("unverified login can resend verification, displays failures, and clears them after retry", async () => {
  authClient.signIn.email.mockResolvedValueOnce({ error: { code: "EMAIL_NOT_VERIFIED" } });
  const screen = await render(Login, {
    params: {},
    form: null,
    data: { googleSignInEnabled: false },
  });
  await screen.getByPlaceholder("Email", { exact: true }).fill("retry@example.com");
  await screen.getByPlaceholder("Password", { exact: true }).fill("test-password");
  await screen.getByRole("button", { name: "Sign In", exact: true }).click();
  const resend = screen.getByRole("button", { name: "Resend email" });
  await expect.element(resend).toBeVisible();
  const pending = Promise.withResolvers<unknown>();
  authClient.sendVerificationEmail.mockReturnValueOnce(pending.promise);
  await resend.click();
  await expect.element(resend).toBeDisabled();
  pending.resolve({ error: { message: "Please wait before trying again" } });
  await expect
    .element(screen.getByText("Please wait before trying again", { exact: false }))
    .toBeVisible();
  authClient.sendVerificationEmail.mockResolvedValueOnce({});
  await resend.click();
  await expect.element(screen.getByText("an email has been sent", { exact: false })).toBeVisible();
  await expect
    .element(screen.getByText("Please wait before trying again", { exact: false }))
    .not.toBeInTheDocument();
  expect(authClient.sendVerificationEmail).toHaveBeenLastCalledWith(
    expect.objectContaining({
      email: "retry@example.com",
      callbackURL: "/g/invitation",
    }),
  );
});

test("password reset requests show success only after delivery succeeds", async () => {
  authClient.signIn.email.mockResolvedValueOnce({
    error: { code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid credentials" },
  });
  const screen = await render(Login, {
    params: {},
    form: null,
    data: { googleSignInEnabled: false },
  });
  await screen.getByPlaceholder("Email", { exact: true }).fill("retry@example.com");
  await screen.getByPlaceholder("Password", { exact: true }).fill("wrong-password");
  await screen.getByRole("button", { name: "Sign In", exact: true }).click();
  const reset = screen.getByRole("button", { name: "Reset password", exact: true });
  authClient.requestPasswordReset.mockResolvedValueOnce({
    error: { message: "Email unavailable" },
  });
  await reset.click();
  await expect.element(screen.getByText("Email unavailable", { exact: false })).toBeVisible();
  await expect
    .element(screen.getByText("If an account with this email exists", { exact: false }))
    .not.toBeInTheDocument();
  const pending = Promise.withResolvers<unknown>();
  authClient.requestPasswordReset.mockReturnValueOnce(pending.promise);
  await reset.click();
  await expect.element(reset).toBeDisabled();
  pending.resolve({});
  await expect
    .element(screen.getByText("If an account with this email exists", { exact: false }))
    .toBeVisible();
  expect(authClient.requestPasswordReset).toHaveBeenLastCalledWith(
    expect.objectContaining({
      email: "retry@example.com",
      redirectTo: "https://example.com/reset-password",
    }),
  );
});

test("registration recovers from failure, then offers verification resend for the submitted email", async () => {
  const screen = await render(Register);
  await screen.getByPlaceholder("Your name").fill("Test User");
  await screen.getByPlaceholder("Email", { exact: true }).fill("signup@example.com");
  await screen.getByPlaceholder("Password", { exact: true }).fill("test-password");
  const submit = screen.getByRole("button", { name: "Create account" });
  authClient.signUp.email.mockRejectedValueOnce(new TypeError("Offline"));
  await submit.click();
  await expect
    .element(screen.getByText("Unable to create your account. Please try again."))
    .toBeVisible();
  authClient.signUp.email.mockResolvedValueOnce({});
  await submit.click();
  await expect
    .element(screen.getByText("Check your inbox to verify your email.", { exact: false }))
    .toBeVisible();
  expect(authClient.signUp.email).toHaveBeenLastCalledWith(
    expect.objectContaining({
      email: "signup@example.com",
      name: "Test User",
      password: "test-password",
      callbackURL: "/g/invitation",
    }),
  );
  authClient.sendVerificationEmail.mockRejectedValueOnce(new TypeError("Offline"));
  await screen.getByRole("button", { name: "Resend email" }).click();
  await expect
    .element(
      screen.getByText("Unable to send verification email. Please try again.", { exact: false }),
    )
    .toBeVisible();
  authClient.sendVerificationEmail.mockResolvedValueOnce({});
  await screen.getByRole("button", { name: "Resend email" }).click();
  await expect.element(screen.getByText("an email has been sent", { exact: false })).toBeVisible();
  expect(authClient.sendVerificationEmail).toHaveBeenLastCalledWith(
    expect.objectContaining({
      email: "signup@example.com",
      callbackURL: "/g/invitation",
    }),
  );
  await screen.getByPlaceholder("Email", { exact: true }).fill("different@example.com");
  await expect
    .element(screen.getByRole("button", { name: "Resend email" }))
    .not.toBeInTheDocument();
});

test.each(["", "?error=INVALID_TOKEN"])(
  "reset links without usable tokens show an error before submission: %s",
  async (search) => {
    page.url = new URL(`https://example.com/reset-password${search}`);
    const screen = await render(ResetPassword);
    await expect
      .element(
        screen.getByText(
          "This password reset link is invalid or has expired. Please request a new one.",
        ),
      )
      .toBeVisible();
    expect(authClient.resetPassword).not.toHaveBeenCalled();
  },
);

test("reset rejects mismatched passwords, preserves the token on retry, and shows completion", async () => {
  page.url = new URL("https://example.com/reset-password?token=reset-token");
  const screen = await render(ResetPassword);
  await screen.getByPlaceholder("New password").fill("new-password");
  await screen.getByPlaceholder("Confirm password").fill("different-password");
  const submit = screen.getByRole("button", { name: "Reset", exact: true });
  await submit.click();
  await expect.element(screen.getByText("Passwords don't match")).toBeVisible();
  expect(authClient.resetPassword).not.toHaveBeenCalled();
  await screen.getByPlaceholder("Confirm password").fill("new-password");
  authClient.resetPassword.mockResolvedValueOnce({ error: { message: "Reset token expired" } });
  await submit.click();
  await expect.element(screen.getByText("Reset token expired")).toBeVisible();
  const pending = Promise.withResolvers<unknown>();
  authClient.resetPassword.mockReturnValueOnce(pending.promise);
  await submit.click();
  await expect.element(submit).toBeDisabled();
  pending.resolve({});
  await expect.element(screen.getByText("Password changed")).toBeVisible();
  expect(authClient.resetPassword).toHaveBeenLastCalledWith(
    expect.objectContaining({
      token: "reset-token",
      newPassword: "new-password",
    }),
  );
});
