<script lang="ts">
  import FormField from "#lib/components/form/form-field.svelte";
  import FormStatus from "#lib/components/form/form-status.svelte";
  import Modal from "#lib/components/ui/modal.svelte";
  import { FormState } from "#lib/types.ts";
  import { refreshAll } from "$app/navigation";

  let { code }: { code: string } = $props();

  let formState = $state(FormState.Idle);
  let statusMessage = $state("");

  let modal = <Modal>$state();

  let inputElement = <HTMLTextAreaElement>$state();
  let postValue = $state("");

  export function show() {
    formState = FormState.Idle;
    modal.show();
    inputElement.focus();
  }

  async function submit(e: Event) {
    e.preventDefault();

    if (postValue.length > 250) {
      formState = FormState.Error;
      statusMessage = "Post is too long";
      return;
    }

    const response = await fetch(`/api/group/${code}/post`, {
      method: "POST",
      body: JSON.stringify({
        message: postValue,
      }),
    });

    if (response.ok) {
      formState = FormState.Success;
      statusMessage = "Posted";
      postValue = "";

      modal.close();
      refreshAll();
    } else {
      formState = FormState.Error;
      statusMessage = (await response.json()).message;
    }
  }
</script>

<Modal title="Create post" bind:this={modal}>
  <FormField
    description="Share something with everyone in the group"
    length={postValue.length}
    maxLength={250}
  >
    <textarea
      class="textarea w-full"
      rows="5"
      placeholder="What's on your mind?"
      bind:this={inputElement}
      bind:value={postValue}
    ></textarea>
  </FormField>
  <FormStatus state={formState}>
    {statusMessage}
  </FormStatus>
  {#snippet buttons()}
    <button class="btn btn-accent" onclick={submit}>Post</button>
  {/snippet}
</Modal>
