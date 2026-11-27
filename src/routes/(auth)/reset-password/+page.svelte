<script lang="ts">
  import { resolve } from "$app/paths";
  import { goto } from "$app/navigation";
  import { authClient } from "#lib/auth-client.js";
  import { onMount } from "svelte";
  import TablerCircleCheckFilled from "~icons/tabler/circle-check-filled";
  import TablerExclamationCircleFilled from "~icons/tabler/exclamation-circle-filled";
  import FormField from "#lib/components/form/form-field.svelte";

  const FormState = {
    Idle: 0,
    Success: 1,
    Error: 2,
  };

  type FormState = (typeof FormState)[keyof typeof FormState];

  let token: string | null = $state(null);

  let formState = $state(FormState.Idle);
  let errorMessage = $state("");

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
      errorMessage = "Passwords don't match";
      return;
    }

    const { error } = await authClient.resetPassword({
      newPassword,
      token,
    });

    if (error) {
      formState = FormState.Error;
      errorMessage = error.message || "";
    } else {
      formState = FormState.Success;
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
{#if formState !== FormState.Idle}
  <p class="self-stretch text-sm font-medium text-base-content/80">
    {#if formState === FormState.Error}
      <span class="text-lg text-error">
        <TablerExclamationCircleFilled class="inline h-[1.2em] w-[1.2em] align-middle" />
      </span>
      {errorMessage}
    {:else if formState === FormState.Success}
      <span class="text-lg text-success">
        <TablerCircleCheckFilled class="inline h-[1.2em] w-[1.2em] align-middle" />
      </span>
      Password has been changed
    {/if}
  </p>
{/if}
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
