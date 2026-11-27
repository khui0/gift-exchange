<script lang="ts">
  import FormField from "#lib/components/form/form-field.svelte";
  import PatternSelector from "#lib/components/ui/pattern-selector.svelte";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import TablerCircleCheckFilled from "~icons/tabler/circle-check-filled";
  import TablerExclamationCircleFilled from "~icons/tabler/exclamation-circle-filled";

  const FormState = {
    Idle: 0,
    Success: 1,
    Error: 2,
  };

  type FormState = (typeof FormState)[keyof typeof FormState];

  let formState = $state(FormState.Idle);
  let errorMessage = $state("");

  let groupName = $state("");
  let groupDescription = $state("");
  let groupBanner = $state(1);

  async function createGroup(e: Event) {
    e.preventDefault();

    const response = await fetch("/api/group", {
      method: "POST",
      body: JSON.stringify({
        name: groupName,
        description: groupDescription,
        pattern: groupBanner,
      }),
    });

    if (response.ok) {
      const group = (await response.json()) as { code: string };

      formState = FormState.Success;

      goto(resolve("/g/[code]", { code: group.code }));
    } else {
      formState = FormState.Error;
      errorMessage = (await response.json()).message;
    }
  }
</script>

<h2>Create a new group</h2>
<FormField
  title="Name*"
  description="Give your group a name. For example, 'Lion Dancing Club Secret Santa'"
  length={groupName.length}
  maxLength={100}
>
  <input type="text" class="input w-full" placeholder="Name your group" bind:value={groupName} />
</FormField>
<FormField
  title="Description*"
  description="What will this group be used for? Maybe add details about the event. This is only visible to people who have joined the group"
  length={groupDescription.length}
  maxLength={250}
>
  <input
    type="text"
    class="input w-full"
    placeholder="Describe this group"
    bind:value={groupDescription}
  />
</FormField>
<FormField title="Banner" description="Select a pattern or image" disableClick>
  <PatternSelector bind:value={groupBanner} />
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
      New group created
    {/if}
  </p>
{/if}
<form method="dialog" class="mt-5 flex gap-2">
  <button class="btn btn-accent" onclick={createGroup}>Create</button>
</form>
