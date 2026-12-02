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

  let inputElement = <HTMLInputElement>$state();
  let nameValue = $state("");
  let urlValue = $state("");
  let notesValue = $state("");

  export function show() {
    if (demo) {
      nameValue = "";
      urlValue = "";
      notesValue = "";
    }
    formState = FormState.Idle;
    modal.show();
    inputElement.focus();
  }

  async function submit(e: Event) {
    e.preventDefault();
    if (demo) return;

    if (nameValue.length > 100) {
      formState = FormState.Error;
      statusMessage = "Name is too long";
      return;
    }

    if (notesValue.length > 250) {
      formState = FormState.Error;
      statusMessage = "Notes is too long";
      return;
    }

    const response = await fetch(`/api/group/${code}/wishlist`, {
      method: "POST",
      body: JSON.stringify({
        name: nameValue,
        url: urlValue.trim() || null,
        notes: notesValue.trim() || null,
      }),
    });

    if (response.ok) {
      formState = FormState.Success;
      statusMessage = "Posted";
      nameValue = "";
      urlValue = "";
      notesValue = "";

      modal.close();
      refreshAll();
    } else {
      formState = FormState.Error;
      statusMessage = (await response.json()).message;
    }
  }
</script>

<Modal title="Add item" bind:this={modal} demoRestricted={!!demo}>
  <FormField
    title="Name*"
    description="What are you wishing for?"
    length={nameValue.length}
    maxLength={100}
  >
    <input
      bind:this={inputElement}
      bind:value={nameValue}
      type="text"
      class="input w-full"
      placeholder="Name"
    />
  </FormField>
  <FormField title="URL" description="Where can someone get this?">
    <input bind:value={urlValue} type="url" class="input w-full" placeholder="URL" />
  </FormField>
  <FormField
    title="Notes"
    description="Anything else you'd like to add?"
    length={notesValue.length}
    maxLength={250}
  >
    <textarea bind:value={notesValue} rows={3} class="textarea w-full" placeholder="Notes"
    ></textarea>
  </FormField>
  <FormStatus state={formState}>
    {statusMessage}
  </FormStatus>
  {#snippet buttons()}
    <button class="btn btn-accent" onclick={submit} disabled={!!demo}>Add</button>
  {/snippet}
</Modal>
