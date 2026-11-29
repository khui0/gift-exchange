<script lang="ts">
  import { authClient } from "#lib/auth-client.js";
  import FormField from "#lib/components/form/form-field.svelte";
  import FormStatus from "#lib/components/form/form-status.svelte";
  import { FormState } from "#lib/types.ts";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { onMount } from "svelte";

  let token: string | null = $state(null);

  let formState = $state(FormState.Idle);
  let statusMessage = $state("");

  let newPassword = $state("");
  let confirmPassword = $state("");

  onMount(() => {
    token = new URLSearchParams(window.location.search).get("token");
  });

  async function resetPassword() {
    if (!token) {
      console.error("No token provided");
      return;
    }

    if (confirmPassword !== newPassword) {
      formState = FormState.Error;
      statusMessage = "Passwords don't match";
      return;
    }

    const { error } = await authClient.resetPassword({
      newPassword,
      token,
    });

    if (error) {
      formState = FormState.Error;
      statusMessage = error.message || "";
    } else {
      formState = FormState.Success;
      statusMessage = "Password changed";
    }
  }
</script>

<h1 class="mb-2 text-2xl font-semibold">Reset password</h1>
<FormField title="Create a new password" description="Must be at least 8 characters long">
  <input
    type="password"
    name="password"
    autocomplete="new-password"
    required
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
<FormStatus state={formState}>
  {statusMessage}
</FormStatus>
<div class="mt-4 flex flex-col gap-2 self-stretch text-center">
  <button class="btn btn-accent" onclick={resetPassword}>Reset</button>
  <button
    class="btn btn-ghost"
    onclick={() => {
      goto(resolve("/(auth)/login"), { replace: true });
    }}
  >
    Back to sign in
  </button>
</div>
