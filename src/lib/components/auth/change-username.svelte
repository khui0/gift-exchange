<script lang="ts">
  import { authClient } from "#lib/auth-client.js";
  import FormField from "#lib/components/form/form-field.svelte";
  import FormStatus from "#lib/components/form/form-status.svelte";
  import { FormState } from "#lib/types.ts";
  import { onMount } from "svelte";

  const session = authClient.useSession();

  let formState = $state(FormState.Idle);
  let statusMessage = $state("");

  let newName = $state("");

  onMount(() => {
    let previousValue = "";
    return session.subscribe((value) => {
      if (!value.data) return;
      if (newName === previousValue) {
        newName = value.data.user.name;
      }
      previousValue = value.data.user.name;
    });
  });

  async function submit() {
    if (formState === FormState.Pending) return;
    formState = FormState.Pending;
    statusMessage = "";
    try {
      const { error } = await authClient.updateUser({
        name: newName,
      });

      if (error) {
        formState = FormState.Error;
        statusMessage = error.message || "";
      } else {
        formState = FormState.Success;
        statusMessage = "Display name changed";
      }
    } catch {
      formState = FormState.Error;
      statusMessage = "Unable to change your display name.";
    }
  }
</script>

<FormField
  title="Display name"
  description="What do you want to be called? This will be visible to anyone in groups you join"
  length={newName.length}
  maxLength={30}
>
  <input type="text" class="input w-full" placeholder="Your name" bind:value={newName} />
</FormField>
<FormStatus state={formState}>
  {statusMessage}
</FormStatus>
<button class="btn mt-3 self-start" onclick={submit} disabled={formState === FormState.Pending}
  >Set new display name</button
>
