<script lang="ts">
  import { authClient } from "#lib/auth-client.js";
  import FormField from "#lib/components/form/form-field.svelte";
  import FormStatus from "#lib/components/form/form-status.svelte";
  import { FormState } from "#lib/types.ts";

  let formState = $state(FormState.Idle);
  let statusMessage = $state("");

  let currentPassword = $state("");
  let newPassword = $state("");
  let confirmPassword = $state("");

  async function changePassword() {
    if (confirmPassword !== newPassword) {
      formState = FormState.Error;
      statusMessage = "Passwords don't match";
      return;
    }

    const { error } = await authClient.changePassword({
      newPassword,
      currentPassword,
      revokeOtherSessions: true,
    });

    if (error) {
      formState = FormState.Error;
      statusMessage = error.message || "";
    } else {
      formState = FormState.Success;
      statusMessage = "Password has been changed";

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
<FormStatus state={formState}>
  {statusMessage}
</FormStatus>
<button class="btn mt-3 self-start" onclick={changePassword}>Change password</button>
