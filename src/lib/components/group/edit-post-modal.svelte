<script lang="ts">
  import FormField from "#lib/components/form/form-field.svelte";
  import FormStatus from "#lib/components/form/form-status.svelte";
  import Modal from "#lib/components/ui/modal.svelte";
  import { FormState, type Post } from "#lib/types.ts";
  import { postFromJson } from "#lib/posts-feed.svelte.js";

  let { code, onupdated }: { code: string; onupdated: (post: Post) => void } = $props();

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
    if (formState === FormState.Pending) return;

    if (!idValue) return;

    if (postValue.length > 250) {
      formState = FormState.Error;
      statusMessage = "Message is too long";
      return;
    }

    const notify = onupdated;
    formState = FormState.Pending;
    try {
      const response = await fetch(`/api/group/${code}/post`, {
        method: "PATCH",
        body: JSON.stringify({ id: idValue, message: postValue }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || "Unable to update post");
      notify(postFromJson(body));

      formState = FormState.Success;
      statusMessage = "Updated post";

      modal.close();
    } catch (error) {
      formState = FormState.Error;
      statusMessage = error instanceof Error ? error.message : "Unable to update post";
    }
  }
</script>

<Modal title="Edit post" bind:this={modal}>
  <FormField
    description="Share something with everyone in the group"
    length={postValue.length}
    maxLength={250}
  >
    <textarea
      class="textarea w-full"
      rows="5"
      placeholder="What's on your mind?"
      bind:value={postValue}
      disabled={formState === FormState.Pending}
    ></textarea>
  </FormField>
  <FormStatus state={formState}>
    {statusMessage}
  </FormStatus>
  {#snippet buttons()}
    <button class="btn" onclick={submit} disabled={formState === FormState.Pending}>Save</button>
  {/snippet}
</Modal>
