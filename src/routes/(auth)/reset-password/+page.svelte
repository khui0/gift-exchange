<script lang="ts">
  import { authClient } from "#lib/auth-client.js";
  import FormField from "#lib/components/form/form-field.svelte";
  import FormStatus from "#lib/components/form/form-status.svelte";
  import { FormState } from "#lib/types.ts";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";

  let formState = $state(FormState.Idle);
  let statusMessage = $state("");
  const invalidLinkMessage =
    "This password reset link is invalid or has expired. Please request a new one.";

  let newPassword = $state("");
  let confirmPassword = $state("");

  async function resetPassword() {
    if (formState === FormState.Pending) return;
    const token = page.url.searchParams.get("token");
    if (!token) {
      formState = FormState.Error;
      statusMessage = invalidLinkMessage;
      return;
    }

    if (confirmPassword !== newPassword) {
      formState = FormState.Error;
      statusMessage = "Passwords don't match";
      return;
    }

    formState = FormState.Pending;
    statusMessage = "";
    try {
      const { error } = await authClient.resetPassword({
        newPassword,
        token,
      });
      if (error) {
        formState = FormState.Error;
        statusMessage = error.message || "Unable to reset your password. Please try again.";
      } else {
        formState = FormState.Success;
        statusMessage = "Password changed";
      }
    } catch {
      formState = FormState.Error;
      statusMessage = "Unable to reset your password. Please try again.";
    }
  }
</script>

<form
  class="flex w-full flex-col items-start gap-2"
  onsubmit={(event) => {
    event.preventDefault();
    resetPassword();
  }}
>
  <h1 class="mb-2 text-2xl font-semibold">Reset password</h1>
  <FormField title="Create a new password" description="Must be at least 8 characters long">
    <input
      type="password"
      name="password"
      autocomplete="new-password"
      required
      minlength={8}
      maxlength={128}
      placeholder="New password"
      class="input w-full"
      bind:value={newPassword}
    />
  </FormField>
  <FormField title="Confirm password">
    <input
      type="password"
      name="confirm-password"
      autocomplete="new-password"
      required
      placeholder="Confirm password"
      class="input mt-1 w-full"
      bind:value={confirmPassword}
    />
  </FormField>
  <FormStatus state={page.url.searchParams.get("token") ? formState : FormState.Error}>
    {page.url.searchParams.get("token") ? statusMessage : invalidLinkMessage}
  </FormStatus>
  <div class="mt-4 flex flex-col gap-2 self-stretch text-center">
    <button type="submit" class="btn btn-accent" disabled={formState === FormState.Pending}
      >Reset</button
    >
    <button
      type="button"
      class="btn btn-ghost"
      onclick={() => {
        goto(resolve("/(auth)/login"), { replace: true });
      }}
    >
      Back to sign in
    </button>
  </div>
</form>
