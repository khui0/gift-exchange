<script lang="ts">
  import { authClient } from "#lib/auth-client.js";
  import FormField from "#lib/components/form/form-field.svelte";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import FormStatus from "#lib/components/form/form-status.svelte";
  import { FormState } from "#lib/types.ts";

  let email: string = $state("");
  let password: string = $state("");
  let name: string = $state("");

  let formState = $state(FormState.Idle);
  let statusMessage = $state("");
  let verificationEmail = $state("");
  let verificationCallbackURL = $state("/");

  async function register() {
    if (formState === FormState.Pending) return;
    const code = page.url.searchParams.get("code");
    const signupEmail = email.trim();
    const callbackURL = code ? `/g/${encodeURIComponent(code)}` : "/";
    formState = FormState.Pending;
    statusMessage = "";
    verificationEmail = "";
    try {
      const { error } = await authClient.signUp.email({
        email: signupEmail,
        password,
        name,
        callbackURL,
      });
      if (error) {
        formState = FormState.Error;
        statusMessage = error.message || "Unable to create your account. Please try again.";
      } else {
        formState = FormState.Success;
        statusMessage = "Check your inbox to verify your email.";
        verificationEmail = signupEmail;
        verificationCallbackURL = callbackURL;
      }
    } catch {
      formState = FormState.Error;
      statusMessage = "Unable to create your account. Please try again.";
    }
  }

  async function resendVerifyEmail() {
    if (formState === FormState.Pending) return;
    formState = FormState.Pending;
    statusMessage = "";
    try {
      const { error } = await authClient.sendVerificationEmail({
        email: verificationEmail,
        callbackURL: verificationCallbackURL,
      });
      if (error) {
        formState = FormState.Error;
        statusMessage = error.message || "Unable to send verification email. Please try again.";
      } else {
        formState = FormState.Success;
        statusMessage = "If your account needs verification, an email has been sent.";
      }
    } catch {
      formState = FormState.Error;
      statusMessage = "Unable to send verification email. Please try again.";
    }
  }
</script>

<form
  class="flex w-full flex-col items-start gap-2"
  onsubmit={(event) => {
    event.preventDefault();
    register();
  }}
>
  <h1 class="mb-2 text-2xl font-semibold">Create an account</h1>
  <FormField
    title="Display name"
    description="What do you want to be called? This will be visible to anyone in groups you join"
  >
    <input
      type="text"
      name="name"
      autocomplete="nickname"
      required
      minlength={2}
      maxlength={30}
      placeholder="Your name"
      class="input w-full"
      bind:value={name}
    />
  </FormField>
  <FormField
    title="Email"
    description="This will be used to sign into your account. We will never send you marketing emails or spam"
  >
    <input
      type="email"
      name="email"
      autocomplete="email"
      required
      placeholder="Email"
      class="input w-full"
      bind:value={email}
    />
  </FormField>
  <FormField title="Password" description="Must be at least 8 characters long">
    <input
      type="password"
      name="password"
      autocomplete="new-password"
      required
      minlength={8}
      maxlength={128}
      placeholder="Password"
      class="input w-full"
      bind:value={password}
    />
  </FormField>
  <FormStatus state={formState}>
    {statusMessage}
    {#if verificationEmail && verificationEmail === email.trim()}
      <button
        type="button"
        class="btn btn-xs"
        disabled={formState === FormState.Pending}
        onclick={resendVerifyEmail}
      >
        Resend email
      </button>
    {/if}
  </FormStatus>
  <div class="mt-4 flex flex-col gap-2 self-stretch text-center">
    <button type="submit" class="btn btn-accent" disabled={formState === FormState.Pending}>
      {#if formState === FormState.Pending}
        <span class="loading loading-sm loading-spinner"></span>
      {:else}
        Create account
      {/if}
    </button>
    <a
      class="btn btn-ghost"
      href={page.url.searchParams.get("code")
        ? resolve(
            `/(auth)/login?${new URLSearchParams({ code: page.url.searchParams.get("code")! })}`,
          )
        : resolve("/(auth)/login")}
    >
      Already have an account?
    </a>
  </div>
</form>
