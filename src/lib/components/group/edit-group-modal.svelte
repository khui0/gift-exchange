<script lang="ts">
  import { refreshAll } from "$app/navigation";
  import Modal from "#lib/components/modal/modal.svelte";
  import TablerCircleCheckFilled from "~icons/tabler/circle-check-filled";
  import TablerExclamationCircleFilled from "~icons/tabler/exclamation-circle-filled";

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

  export function show(name: string, description: string) {
    formState = FormState.Idle;
    nameValue = name;
    descriptionValue = description;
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
  <input type="text" class="input w-full" placeholder="Name" bind:value={nameValue} />
  <p
    class={{
      "text-end text-xs font-semibold text-base-content/50": true,
      "text-error": nameValue.length > 100,
    }}
  >
    {nameValue.length}/100
  </p>
  <input type="text" class="input w-full" placeholder="Description" bind:value={descriptionValue} />
  <p
    class={{
      "text-end text-xs font-semibold text-base-content/50": true,
      "text-error": descriptionValue.length > 250,
    }}
  >
    {descriptionValue.length}/250
  </p>
  {#if formState !== FormState.Idle}
    <p class="self-stretch text-sm font-medium text-base-content/80">
      {#if formState === FormState.Error}
        <span class="text-lg text-error">
          <TablerExclamationCircleFilled class="inline h-[1.2em] w-[1.2em] align-middle" />
        </span>
        {errorMessage}
      {:else if formState === FormState.Success}
        <span class="text-lg text-success">
          <TablerCircleCheckFilled class="inline h-[1.2em] w-[1.2em] align-middle" />
        </span>
        Updated group information
      {/if}
    </p>
  {/if}
  <button class="btn" onclick={submit}>Save</button>
</Modal>
