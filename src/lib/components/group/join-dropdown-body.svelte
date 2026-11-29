<script lang="ts">
  import FormStatus from "#lib/components/form/form-status.svelte";
  import { FormState, type GroupRecord } from "#lib/types.ts";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  let formState = $state(FormState.Idle);
  let statusMessage = $state("");

  let textField = $state("");

  async function joinGroup(e: Event) {
    e.preventDefault();

    const pattern = /.*\/g\/([A-Za-z0-9]{7})/;
    const code = textField.match(pattern)?.[1] || textField;

    const response = await fetch(`/api/group/${code}`, {
      method: "GET",
    });

    if (response.ok) {
      const group = (await response.json()) as GroupRecord;

      textField = "";

      goto(resolve("/g/[code]", { code: group.code }));
    } else {
      formState = FormState.Error;
      statusMessage = (await response.json()).message;
    }
  }
</script>

<form
  class="flex flex-col gap-2"
  onsubmit={(e) => {
    e.preventDefault();
    joinGroup(e);
  }}
>
  <input type="text" class="input w-full" placeholder="Group code" bind:value={textField} />
  <FormStatus state={formState}>
    {statusMessage}
  </FormStatus>
  <button class="btn" onclick={joinGroup}>Join</button>
</form>
