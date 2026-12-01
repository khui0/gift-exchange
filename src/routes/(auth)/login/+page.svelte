<script lang="ts">
  import { authClient } from "#lib/auth-client.js";
  import FormStatus from "#lib/components/form/form-status.svelte";
  import { FormState } from "#lib/types.ts";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import GoogleIcon from "~icons/thesvg-color/google";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  let email: string = $state("");
  let password: string = $state("");
  let rememberMe: boolean = $state(false);

  let formState = $state(FormState.Idle);
  let errorMessage = $state("");
  let errorCode = $state("");

  let verificationState = $state(FormState.Idle);
  let verificationMessage = $state("");
  let sentReset = $state(false);

  async function signIn() {
    if (formState === FormState.Pending || verificationState === FormState.Pending) return;
    formState = FormState.Pending;
    errorMessage = "";
    errorCode = "";
    sentReset = false;
    verificationState = FormState.Idle;
    verificationMessage = "";
    const code = page.url.searchParams.get("code");
    try {
      const { error } = await authClient.signIn.email({
        email: email.trim(),
        password,
        callbackURL: code ? `/g/${encodeURIComponent(code)}` : "/",
        rememberMe,
      });
      if (error) {
        formState = FormState.Error;
        errorMessage = error.message || "Unable to sign in. Please try again.";
        errorCode = error.code || "";
      } else {
        formState = FormState.Idle;
      }
    } catch {
      formState = FormState.Error;
      errorMessage = "Unable to sign in. Please try again.";
    }
  }

  async function signInWithGoogle() {
    if (!data.googleSignInEnabled) return;
    if (formState === FormState.Pending || verificationState === FormState.Pending) return;
    formState = FormState.Pending;
    errorMessage = "";
    errorCode = "";
    sentReset = false;
    verificationState = FormState.Idle;
    verificationMessage = "";
    const code = page.url.searchParams.get("code");
    try {
      const { error } = await authClient.signIn.social({
        provider: "google",
        callbackURL: code ? `/g/${encodeURIComponent(code)}` : "/",
      });
      if (error) {
        formState = FormState.Error;
        errorMessage = error.message || "Unable to sign in. Please try again.";
      } else {
        formState = FormState.Idle;
      }
    } catch {
      formState = FormState.Error;
      errorMessage = "Unable to sign in. Please try again.";
    }
  }

  async function resendVerifyEmail() {
    if (formState === FormState.Pending || verificationState === FormState.Pending) return;
    verificationState = FormState.Pending;
    verificationMessage = "";
    const code = page.url.searchParams.get("code");
    try {
      const { error } = await authClient.sendVerificationEmail({
        email: email.trim(),
        callbackURL: code ? `/g/${encodeURIComponent(code)}` : "/",
      });
      if (error) {
        verificationState = FormState.Error;
        verificationMessage =
          error.message || "Unable to send verification email. Please try again.";
      } else {
        verificationState = FormState.Success;
        verificationMessage = "If your account needs verification, an email has been sent.";
      }
    } catch {
      verificationState = FormState.Error;
      verificationMessage = "Unable to send verification email. Please try again.";
    }
  }

  async function requestPasswordReset() {
    if (formState === FormState.Pending || verificationState === FormState.Pending) return;
    formState = FormState.Pending;
    errorMessage = "";
    sentReset = false;
    try {
      const { error } = await authClient.requestPasswordReset({
        email: email.trim(),
        redirectTo: page.url.origin + resolve("/(auth)/reset-password"),
      });
      if (error) {
        formState = FormState.Error;
        errorMessage = error.message || "Unable to send password reset email. Please try again.";
      } else {
        formState = FormState.Success;
        sentReset = true;
      }
    } catch {
      formState = FormState.Error;
      errorMessage = "Unable to send password reset email. Please try again.";
    }
  }
</script>

<form
  class="flex w-full flex-col items-start gap-2"
  onsubmit={(event) => {
    event.preventDefault();
    signIn();
  }}
>
  <h1 class="mb-2 text-2xl font-semibold">Welcome back!</h1>
  <button
    type="button"
    class="btn w-full"
    disabled={!data.googleSignInEnabled ||
      formState === FormState.Pending ||
      verificationState === FormState.Pending}
    onclick={signInWithGoogle}
  >
    <GoogleIcon />
    Sign in with Google
  </button>
  <p class="my-3 self-center text-center text-sm text-base-content/50">or</p>
  <input
    type="email"
    name="email"
    autocomplete="email"
    required
    placeholder="Email"
    class="input w-full"
    bind:value={email}
    disabled={formState === FormState.Pending || verificationState === FormState.Pending}
  />
  <input
    type="password"
    name="password"
    autocomplete="current-password"
    required
    placeholder="Password"
    class="input w-full"
    bind:value={password}
  />
  <label class="label text-sm select-none">
    <input type="checkbox" bind:checked={rememberMe} class="checkbox checkbox-sm" />
    Remember me
  </label>
  <FormStatus
    state={errorCode === "EMAIL_NOT_VERIFIED" && verificationState !== FormState.Idle
      ? verificationState
      : formState}
  >
    {#if errorCode === "EMAIL_NOT_VERIFIED"}
      Pending email verification.
      {verificationMessage}
      <button
        type="button"
        class="btn btn-xs"
        disabled={verificationState === FormState.Pending}
        onclick={resendVerifyEmail}>Resend email</button
      >
    {:else if errorCode === "INVALID_EMAIL_OR_PASSWORD"}
      {#if sentReset}
        If an account with this email exists, an email has been sent.
      {:else}
        {errorMessage}
        <button
          type="button"
          class="btn btn-xs"
          disabled={formState === FormState.Pending}
          onclick={requestPasswordReset}
        >
          Reset password
        </button>
      {/if}
    {:else}
      {errorMessage}
    {/if}
  </FormStatus>
  <div class="mt-4 flex flex-col gap-2 self-stretch text-center">
    <button
      type="submit"
      class="btn btn-accent"
      disabled={formState === FormState.Pending || verificationState === FormState.Pending}
    >
      Sign In
    </button>
    <a
      class="btn btn-ghost"
      href={page.url.searchParams.get("code")
        ? resolve(
            `/(auth)/register?${new URLSearchParams({ code: page.url.searchParams.get("code")! })}`,
          )
        : resolve("/(auth)/register")}
    >
      Don't have an account?
    </a>
  </div>
</form>
