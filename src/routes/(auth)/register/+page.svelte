<script lang="ts">
  import { authClient } from "#lib/auth-client.js";
  import FormField from "#lib/components/form/form-field.svelte";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import FormStatus from "#lib/components/form/form-status.svelte";
  import { FormState } from "#lib/types.ts";

  let email: string = $state("");
  let password: string = $state("");
  let name: string = $state("");
  let image: string = $state("");

  let formState = $state(FormState.Idle);
  let statusMessage = $state("");
  let verificationEmail = $state("");
  let verificationCallbackURL = $state("/");

  async function register() {
    if (formState === FormState.Pending) return;
    const code = new URLSearchParams(window.location.search).get("code");
    const signupEmail = email;
    const callbackURL = code ? `/g/${code}` : "/";

    await authClient.signUp.email(
      {
        email,
        password,
        name,
        image,
        callbackURL,
      },
      {
        onRequest: () => {
          formState = FormState.Pending;
          statusMessage = "";
          verificationEmail = "";
        },
        onSuccess: () => {
          formState = FormState.Success;
          statusMessage = "Check your inbox to verify your email.";
          verificationEmail = signupEmail;
          verificationCallbackURL = callbackURL;
        },
        onError: (ctx) => {
          formState = FormState.Error;
          statusMessage = ctx.error.message;
        },
      },
    );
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

<h1 class="mb-2 text-2xl font-semibold">Create an account</h1>
<FormField
  title="Display name"
  description="What do you want to be called? This will be visible to anyone in groups you join"
>
  <input type="text" placeholder="Your name" class="input w-full" bind:value={name} />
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
    placeholder="Password"
    class="input w-full"
    bind:value={password}
  />
</FormField>
<FormStatus state={formState}>
  {statusMessage}
  {#if verificationEmail && verificationEmail === email}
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
<div class="mt-4 flex flex-col gap-1 self-stretch text-center">
  <button class="btn btn-accent" disabled={formState === FormState.Pending} onclick={register}>
    {#if formState === FormState.Pending}
      <span class="loading loading-sm loading-spinner"></span>
    {:else}
      Create account
    {/if}
  </button>
  <button
    class="btn btn-ghost"
    onclick={() => {
      goto(resolve("/(auth)/login"), { replace: true });
    }}
  >
    Already have an account?
  </button>
</div>
