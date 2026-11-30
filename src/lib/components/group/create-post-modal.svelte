<script lang="ts">
  import FormField from "#lib/components/form/form-field.svelte";
  import FormStatus from "#lib/components/form/form-status.svelte";
  import Modal from "#lib/components/ui/modal.svelte";
  import { FormState, type Post } from "#lib/types.ts";
  import { postFromJson } from "#lib/posts-feed.svelte.js";

  let { code, oncreated }: { code: string; oncreated: (post: Post) => void } = $props();

  let formState = $state(FormState.Idle);
  let statusMessage = $state("");

  let modal = <Modal>$state();

  let inputElement: HTMLTextAreaElement | undefined;
  function attachInput(element: HTMLTextAreaElement) {
    inputElement = element;
    return () => {
      inputElement = undefined;
    };
  }
  let postValue = $state("");

  export function show() {
    formState = FormState.Idle;
    modal.show();
    inputElement?.focus();
  }

  async function submit(e: Event) {
    e.preventDefault();
    if (formState === FormState.Pending) return;

    if (postValue.length > 250) {
      formState = FormState.Error;
      statusMessage = "Post is too long";
      return;
    }

    const notify = oncreated;
    formState = FormState.Pending;
    try {
      const response = await fetch(`/api/group/${code}/post`, {
        method: "POST",
        body: JSON.stringify({ message: postValue }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || "Unable to create post");
      notify(postFromJson(body));

      formState = FormState.Success;
      statusMessage = "Posted";
      postValue = "";

      modal.close();
    } catch (error) {
      formState = FormState.Error;
      statusMessage = error instanceof Error ? error.message : "Unable to create post";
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
      {@attach attachInput}
      bind:value={postValue}
      disabled={formState === FormState.Pending}
    ></textarea>
  </FormField>
  <FormStatus state={formState}>
    {statusMessage}
  </FormStatus>
  {#snippet buttons()}
    <button class="btn btn-accent" onclick={submit} disabled={formState === FormState.Pending}
      >Post</button
    >
  {/snippet}
</Modal>
