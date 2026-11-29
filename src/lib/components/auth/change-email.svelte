<script lang="ts">
  import { authClient } from "#lib/auth-client.js";
  import FormField from "#lib/components/form/form-field.svelte";
  import FormStatus from "#lib/components/form/form-status.svelte";
  import { FormState } from "#lib/types.ts";

  const session = authClient.useSession();

  let formState = $state(FormState.Idle);
  let statusMessage = $state("");

  let newEmail = $state("");

  session.subscribe((value) => {
    if (!value.data) return;
    newEmail = value.data.user.email;
  });

  async function changeEmail() {
    const { error } = await authClient.changeEmail({
      newEmail: newEmail.trim(),
      callbackURL: "/",
    });

    if (error) {
      formState = FormState.Error;
      statusMessage =
        error.code === "VALIDATION_ERROR"
          ? "Please enter a valid email address."
          : error.message || "Unable to change your email.";
    } else {
      formState = FormState.Success;
      statusMessage =
        "An email has been sent to your current email. Check your inbox to confirm the change.";
    }
  }
</script>

<FormField title="Email" description="This is what you'll use to log in">
  <input
    type="email"
    autocomplete="email"
    class="input w-full"
    placeholder="New Email"
    bind:value={newEmail}
  />
</FormField>
<FormStatus state={formState}>
  {statusMessage}
</FormStatus>
<button class="btn mt-3 self-start" onclick={changeEmail}>Set new email</button>
