<script lang="ts">
  import { getDemo } from "#lib/demo/context.ts";
  import FormField from "#lib/components/form/form-field.svelte";
  import FormStatus from "#lib/components/form/form-status.svelte";
  import Modal from "#lib/components/ui/modal.svelte";
  import PatternSelector from "#lib/components/ui/pattern-selector.svelte";
  import { FormState } from "#lib/types.ts";
  import { refreshAll } from "$app/navigation";

  const demo = getDemo();

  let { code }: { code: string } = $props();

  let formState = $state(FormState.Idle);
  let statusMessage = $state("");

  let modal = <Modal>$state();

  let nameValue = $state("");
  let descriptionValue = $state("");
  let patternValue: number = $state(1);

  export function show(name: string, description: string, pattern: number) {
    formState = FormState.Idle;
    nameValue = name;
    descriptionValue = description;
    patternValue = pattern;
    modal.show();
  }

  async function submit(e: Event) {
    e.preventDefault();
    if (demo) return;

    if (nameValue.length > 100) {
      formState = FormState.Error;
      statusMessage = "Group name is too long";
      return;
    }

    if (descriptionValue.length > 250) {
      formState = FormState.Error;
      statusMessage = "Group description is too long";
      return;
    }

    const response = await fetch(`/api/group/${code}`, {
      method: "PATCH",
      body: JSON.stringify({
        name: nameValue,
        description: descriptionValue,
        pattern: patternValue,
      }),
    });

    if (response.ok) {
      formState = FormState.Success;
      statusMessage = "Updated";

      modal.close();
      refreshAll();
    } else {
      formState = FormState.Error;
      statusMessage = (await response.json()).message;
    }
  }
</script>

<Modal title="Edit group" bind:this={modal} demoRestricted={!!demo}>
  <FormField
    title="Name*"
    description="Give your group a name. For example, 'Lion Dancing Club Secret Santa'"
    length={nameValue.length}
    maxLength={100}
  >
    <input type="text" class="input w-full" placeholder="Name" bind:value={nameValue} />
  </FormField>
  <FormField
    title="Description*"
    description="What will this group be used for?"
    length={descriptionValue.length}
    maxLength={250}
  >
    <input
      type="text"
      class="input w-full"
      placeholder="Description"
      bind:value={descriptionValue}
    />
  </FormField>
  <FormField title="Banner" description="Select a pattern or image" disableClick>
    <PatternSelector bind:value={patternValue} />
  </FormField>
  <FormStatus state={formState}>
    {statusMessage}
  </FormStatus>
  {#snippet buttons()}
    <button class="btn" onclick={submit} disabled={!!demo}>Save</button>
  {/snippet}
</Modal>
