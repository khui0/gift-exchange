<script lang="ts">
  import { authClient } from "#lib/auth-client.js";
  import FormField from "#lib/components/form/form-field.svelte";
  import FormStatus from "#lib/components/form/form-status.svelte";
  import { FormState } from "#lib/types.ts";
  import { onMount } from "svelte";

  const session = authClient.useSession();

  let formState = $state(FormState.Idle);
  let statusMessage = $state("");

  let newEmail = $state("");

  onMount(() => {
    let previousValue = "";
    return session.subscribe((value) => {
      if (!value.data) return;
      if (newEmail === previousValue) {
        newEmail = value.data.user.email;
      }
      previousValue = value.data.user.email;
    });
  });

  async function changeEmail() {
    if (formState === FormState.Pending) return;
    formState = FormState.Pending;
    statusMessage = "";
    try {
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
    } catch {
      formState = FormState.Error;
      statusMessage = "Unable to change your email.";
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
<button class="btn mt-3 self-start" onclick={changeEmail} disabled={formState === FormState.Pending}
  >Set new email</button
>
