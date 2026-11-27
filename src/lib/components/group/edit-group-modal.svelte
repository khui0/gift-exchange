<script lang="ts">
  import Modal from "#lib/components/ui/modal.svelte";
  import PatternSelector from "#lib/components/ui/pattern-selector.svelte";
  import { refreshAll } from "$app/navigation";
  import TablerCircleCheckFilled from "~icons/tabler/circle-check-filled";
  import TablerExclamationCircleFilled from "~icons/tabler/exclamation-circle-filled";
  import FormField from "../form/form-field.svelte";

  let { code }: { code: string } = $props();

  const FormState = {
    Idle: 0,
    Success: 1,
    Error: 2,
  };

  type FormState = (typeof FormState)[keyof typeof FormState];

  let formState = $state(FormState.Idle);
  let errorMessage = $state("");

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

    if (nameValue.length > 100) {
      formState = FormState.Error;
      errorMessage = "Group name is too long";
      return;
    }

    if (descriptionValue.length > 250) {
      formState = FormState.Error;
      errorMessage = "Group description is too long";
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

      modal.close();
      refreshAll();
    } else {
      formState = FormState.Error;
      errorMessage = (await response.json()).message;
    }
  }
</script>

<Modal title="Edit Group" bind:this={modal}>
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
    description="What will this group be used for? Maybe add details about the event. This is only visible to people who have joined the group"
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
  {#if formState !== FormState.Idle}
    <p class="self-stretch text-sm font-medium text-base-content/80">
      {#if formState === FormState.Error}
        <span class="text-lg text-error">
          <TablerExclamationCircleFilled class="inline h-[1em] w-[1em] align-middle" />
        </span>
        {errorMessage}
      {:else if formState === FormState.Success}
        <span class="text-lg text-success">
          <TablerCircleCheckFilled class="inline h-[1em] w-[1em] align-middle" />
        </span>
        Updated group information
      {/if}
    </p>
  {/if}
  <button class="btn" onclick={submit}>Save</button>
</Modal>
