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
  let idValue: number | null = $state(null);
  let nameValue = $state("");
  let urlValue: string | null = $state(null);
  let notesValue: string | null = $state(null);

  export function show(id: number, name: string, url: string | null, notes: string | null) {
    formState = FormState.Idle;

    idValue = id;
    nameValue = name;
    urlValue = url;
    notesValue = notes;

    modal.show();
    inputElement.focus();
  }

  async function submit(e: Event) {
    e.preventDefault();
    if (demo) return;

    if (!idValue) return;

    if (nameValue.length > 100) {
      formState = FormState.Error;
      statusMessage = "Name is too long";
      return;
    }

    if (notesValue && notesValue.length > 250) {
      formState = FormState.Error;
      statusMessage = "Notes is too long";
      return;
    }

    const response = await fetch(`/api/group/${code}/wishlist`, {
      method: "PATCH",
      body: JSON.stringify({
        id: idValue,
        name: nameValue,
        url: urlValue?.trim() || null,
        notes: notesValue?.trim() || null,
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

<Modal title="Edit item" bind:this={modal} demoRestricted={!!demo}>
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
    length={notesValue?.length || 0}
    maxLength={250}
  >
    <textarea bind:value={notesValue} rows={3} class="textarea w-full" placeholder="Notes"
    ></textarea>
  </FormField>
  <FormStatus state={formState}>
    {statusMessage}
  </FormStatus>
  {#snippet buttons()}
    <button class="btn btn-accent" onclick={submit} disabled={!!demo}>Save</button>
  {/snippet}
</Modal>
