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

  let idValue: number | null = $state(null);
  let postValue = $state("");

  export function show(id: number, message: string) {
    formState = FormState.Idle;
    idValue = id;
    postValue = message;
    modal.show();
  }

  async function submit(e: Event) {
    e.preventDefault();
    if (demo) return;

    if (!idValue) return;

    if (postValue.length > 500) {
      formState = FormState.Error;
      statusMessage = "Message is too long";
      return;
    }

    const response = await fetch(`/api/group/${code}/post`, {
      method: "PATCH",
      body: JSON.stringify({
        id: idValue,
        message: postValue,
      }),
    });

    if (response.ok) {
      formState = FormState.Success;
      statusMessage = "Updated post";

      modal.close();
      refreshAll();
    } else {
      formState = FormState.Error;
      statusMessage = (await response.json()).message;
    }
  }
</script>

<Modal title="Edit post" bind:this={modal} demoRestricted={!!demo}>
  <FormField
    description="Share something with everyone in the group"
    length={postValue.length}
    maxLength={500}
  >
    <textarea
      class="textarea w-full"
      rows="5"
      placeholder="What's on your mind?"
      bind:value={postValue}
    ></textarea>
  </FormField>
  <FormStatus state={formState}>
    {statusMessage}
  </FormStatus>
  {#snippet buttons()}
    <button class="btn" onclick={submit} disabled={!!demo}>Save</button>
  {/snippet}
</Modal>
