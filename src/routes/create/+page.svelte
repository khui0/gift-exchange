<script lang="ts">
  import FormField from "#lib/components/form/form-field.svelte";
  import FormStatus from "#lib/components/form/form-status.svelte";
  import PatternSelector from "#lib/components/ui/pattern-selector.svelte";
  import { FormState } from "#lib/types.ts";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  let formState = $state(FormState.Idle);
  let statusMessage = $state("");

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
      statusMessage = "Created new group";

      goto(resolve("/g/[code]", { code: group.code }));
    } else {
      formState = FormState.Error;
      statusMessage = (await response.json()).message;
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
<FormStatus state={formState}>
  {statusMessage}
</FormStatus>
<form method="dialog" class="mt-5 flex gap-2">
  <button class="btn btn-accent" onclick={createGroup}>Create</button>
</form>
