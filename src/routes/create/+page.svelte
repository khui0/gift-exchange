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
  let createdCode: string | undefined;

  async function createGroup(e: Event) {
    e.preventDefault();

    if (formState === FormState.Pending) return;
    formState = FormState.Pending;
    statusMessage = "";

    try {
      if (createdCode === undefined) {
        const response = await fetch("/api/group", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: groupName,
            description: groupDescription,
            pattern: groupBanner,
          }),
        });
        const result = await response.json();

        if (!response.ok) {
          formState = FormState.Error;
          statusMessage = result.message || "Unable to create group. Please try again.";
          return;
        }
        const code: unknown = result?.code;
        if (typeof code !== "string") {
          throw new Error("Invalid response");
        }
        createdCode = code;
      }

      statusMessage = "Created new group";
      await goto(resolve("/g/[code]", { code: createdCode }));
      formState = FormState.Success;
    } catch {
      formState = FormState.Error;
      statusMessage =
        createdCode === undefined
          ? "Unable to create group. Please try again."
          : "Your group was created, but could not be opened. Try again to open it.";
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
  description="What will this group be used for?"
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
  <button class="btn btn-accent" onclick={createGroup} disabled={formState === FormState.Pending}
    >Create</button
  >
</form>
