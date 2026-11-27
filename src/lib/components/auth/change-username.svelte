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

  const session = authClient.useSession();

  let formState = $state(FormState.Idle);
  let errorMessage = $state("");

  let newName = $state("");

  session.subscribe((value) => {
    if (!value.data) return;
    newName = value.data.user.name;
  });

  async function submit() {
    const { error } = await authClient.updateUser({
      name: newName,
    });

    if (error) {
      formState = FormState.Error;
      errorMessage = error.message || "";
    } else {
      formState = FormState.Success;
    }
  }
</script>

<FormField
  title="Display name"
  description="What do you want to be called? This will be visible to anyone in groups you join"
>
  <input type="text" class="input w-full" placeholder="Your name" bind:value={newName} />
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
      Display name changed
    {/if}
  </p>
{/if}
<button class="btn self-start" onclick={submit}>Set new display name</button>
