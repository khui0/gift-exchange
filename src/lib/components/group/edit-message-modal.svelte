<script lang="ts">
  import { getDemo } from "#lib/demo/context.ts";
  import FormField from "#lib/components/form/form-field.svelte";
  import FormStatus from "#lib/components/form/form-status.svelte";
  import Modal from "#lib/components/ui/modal.svelte";
  import { refreshAll } from "$app/navigation";
  import { FormState } from "#lib/types.ts";

  const demo = getDemo();

  let { code }: { code: string } = $props();

  let formState = $state(FormState.Idle);
  let statusMessage = $state("");

  let modal = <Modal>$state();

  let messageValue = $state("");

  export function show(message: string) {
    formState = FormState.Idle;
    messageValue = message;
    modal.show();
  }

  async function submit(e: Event) {
    e.preventDefault();
    if (demo) return;

    if (messageValue.length > 250) {
      formState = FormState.Error;
      statusMessage = "Message is too long";
      return;
    }

    const response = await fetch(`/api/group/${code}/user`, {
      method: "PATCH",
      body: JSON.stringify({
        message: messageValue,
      }),
    });

    if (response.ok) {
      formState = FormState.Success;
      statusMessage = "Updated message";

      modal.close();
      refreshAll();
    } else {
      formState = FormState.Error;
      statusMessage = (await response.json()).message;
    }
  }
</script>

<Modal title="Edit message" bind:this={modal} demoRestricted={!!demo}>
  <FormField
    length={messageValue.length}
    maxLength={250}
    description="Leave a message for your gifter. This is private and can only be seen by whoever has you as their recipient"
  >
    <textarea class="textarea w-full" rows="3" placeholder="Message" bind:value={messageValue}
    ></textarea>
  </FormField>
  <FormStatus state={formState}>
    {statusMessage}
  </FormStatus>
  {#snippet buttons()}
    <button class="btn" onclick={submit} disabled={!!demo}>Save</button>
  {/snippet}
</Modal>
