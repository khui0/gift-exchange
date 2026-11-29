<script lang="ts">
  import FormField from "#lib/components/form/form-field.svelte";
  import FormStatus from "#lib/components/ui/form-status.svelte";
  import Modal from "#lib/components/ui/modal.svelte";
  import { refreshAll } from "$app/navigation";

  let { code }: { code: string } = $props();

  const FormState = {
    Idle: 0,
    Success: 1,
    Error: 2,
  };

  type FormState = (typeof FormState)[keyof typeof FormState];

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

<Modal title="Edit Message" bind:this={modal}>
  <FormField
    title="Your message"
    length={messageValue.length}
    maxLength={250}
    description="Leave a message for your gifter. This is private and can only be seen by whoever has you as their recipient"
  >
    <input type="text" class="input w-full" placeholder="Message" bind:value={messageValue} />
  </FormField>
  <FormStatus state={formState}>
    {statusMessage}
  </FormStatus>
  <button class="btn" onclick={submit}>Save</button>
</Modal>
