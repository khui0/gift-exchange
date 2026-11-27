<script lang="ts">
  import type { GroupRecord } from "#lib/types.ts";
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
      errorMessage = (await response.json()).message;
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
  {#if formState !== FormState.Idle}
    <p class="text-sm">
      {#if formState === FormState.Error}
        <span class="text-lg text-error">
          <TablerExclamationCircleFilled class="inline h-[1em] w-[1em] align-middle" />
        </span>
        {errorMessage}
      {:else if formState === FormState.Success}
        <span class="text-lg text-success">
          <TablerCircleCheckFilled class="inline h-[1em] w-[1em] align-middle" />
        </span>
        Joined group
      {/if}
    </p>
  {/if}
  <button class="btn" onclick={joinGroup}>Join</button>
</form>
