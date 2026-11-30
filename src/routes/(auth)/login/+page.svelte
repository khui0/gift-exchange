<script lang="ts">
  import { authClient } from "#lib/auth-client.js";
  import FormStatus from "#lib/components/form/form-status.svelte";
  import { FormState } from "#lib/types.ts";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";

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
    if (verificationState === FormState.Pending) return;
    verificationState = FormState.Idle;
    verificationMessage = "";
    const code = new URLSearchParams(window.location.search).get("code");

    const { error } = await authClient.signIn.email({
      email,
      password,
      callbackURL: code ? `/g/${code}` : "/",
      rememberMe,
    });
    if (error) {
      formState = FormState.Error;
      errorMessage = error.message || "";
      errorCode = error.code || "";
    } else {
      formState = FormState.Idle;
    }
  }

  async function resendVerifyEmail() {
    if (verificationState === FormState.Pending) return;
    verificationState = FormState.Pending;
    verificationMessage = "";
    const code = new URLSearchParams(window.location.search).get("code");
    try {
      const { error } = await authClient.sendVerificationEmail({
        email,
        callbackURL: code ? `/g/${code}` : "/",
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
    sentReset = true;
    await authClient.requestPasswordReset({
      email,
      redirectTo: page.url.origin + "/reset-password",
    });
  }
</script>

<h1 class="mb-2 text-2xl font-semibold">Welcome back!</h1>
<input
  type="email"
  name="email"
  autocomplete="email"
  required
  placeholder="Email"
  class="input w-full"
  bind:value={email}
  disabled={verificationState === FormState.Pending}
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
      <button type="button" class="btn btn-xs" onclick={requestPasswordReset}>
        Reset password
      </button>
    {/if}
  {:else}
    {errorMessage}
  {/if}
</FormStatus>
<div class="mt-4 flex flex-col gap-2 self-stretch text-center">
  <button
    class="btn btn-accent"
    disabled={verificationState === FormState.Pending}
    onclick={signIn}
  >
    Sign In
  </button>
  <button
    class="btn btn-ghost"
    onclick={() => {
      goto(resolve("/(auth)/register"), { replace: true });
    }}
  >
    Don't have an account?
  </button>
</div>
