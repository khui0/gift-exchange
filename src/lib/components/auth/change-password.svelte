<script lang="ts">
  import { authClient } from "#lib/auth-client.js";
  import TablerCircleCheckFilled from "~icons/tabler/circle-check-filled";
  import TablerExclamationCircleFilled from "~icons/tabler/exclamation-circle-filled";
  import FormField from "../form/form-field.svelte";

  const FormState = {
    Idle: 0,
    Success: 1,
    Error: 2,
  };

  type FormState = (typeof FormState)[keyof typeof FormState];

  let formState = $state(FormState.Idle);
  let errorMessage = $state("");

  let currentPassword = $state("");
  let newPassword = $state("");
  let confirmPassword = $state("");

  async function changePassword() {
    if (confirmPassword !== newPassword) {
      formState = FormState.Error;
      errorMessage = "Passwords don't match";
      return;
    }

    const { error } = await authClient.changePassword({
      newPassword,
      currentPassword,
      revokeOtherSessions: true,
    });

    if (error) {
      formState = FormState.Error;
      errorMessage = error.message || "";
    } else {
      formState = FormState.Success;
      currentPassword = "";
      newPassword = "";
      confirmPassword = "";
    }
  }
</script>

<FormField title="Current password" description="Enter your current password">
  <input
    type="password"
    name="password"
    autocomplete="current-password"
    class="input w-full"
    placeholder="Your current password"
    bind:value={currentPassword}
  />
</FormField>
<FormField title="New password" description="Must be at least 8 characters long">
  <input
    type="password"
    name="new-password"
    autocomplete="new-password"
    class="input w-full"
    placeholder="New password"
    bind:value={newPassword}
  />
</FormField>
<FormField title="Confirm new password">
  <input
    type="password"
    name="confirm-password"
    autocomplete="new-password"
    class="input w-full"
    placeholder="Confirm new password"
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
<button class="btn self-start" onclick={changePassword}>Change password</button>
