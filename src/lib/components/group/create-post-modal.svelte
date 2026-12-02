<script lang="ts">
  import { getDemo } from "#lib/demo/context.ts";
  import FormField from "#lib/components/form/form-field.svelte";
  import FormStatus from "#lib/components/form/form-status.svelte";
  import Modal from "#lib/components/ui/modal.svelte";
  import { FormState } from "#lib/types.ts";
  import { refreshAll } from "$app/navigation";

  const demo = getDemo();

  let { code }: { code: string } = $props();

  let formState = $state(FormState.Idle);
  let statusMessage = $state("");

  let modal = <Modal>$state();

  let inputElement = <HTMLTextAreaElement>$state();
  let postValue = $state("");

  export function show() {
    if (demo) {
      postValue = "";
    }
    formState = FormState.Idle;
    modal.show();
    inputElement.focus();
  }

  async function submit(e: Event) {
    e.preventDefault();
    if (demo) return;

    if (postValue.length > 500) {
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

<Modal title="Create post" bind:this={modal} demoRestricted={!!demo}>
  <FormField
    description="Share something with everyone in the group"
    length={postValue.length}
    maxLength={500}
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
    <button class="btn btn-accent" onclick={submit} disabled={!!demo}>Post</button>
  {/snippet}
</Modal>
