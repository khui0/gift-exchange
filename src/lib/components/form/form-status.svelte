<script lang="ts">
  import { FormState } from "#lib/types.ts";
  import type { Snippet } from "svelte";
  import TablerCircleCheckFilled from "~icons/tabler/circle-check-filled";
  import TablerExclamationCircleFilled from "~icons/tabler/exclamation-circle-filled";

  let {
    state = FormState.Idle,
    children,
  }: {
    state?: FormState;
    children?: Snippet;
  } = $props();
</script>

{#if state !== FormState.Idle}
  <p class="self-stretch text-sm font-medium text-base-content/80">
    {#if state === FormState.Error}
      <span class="text-lg text-error">
        <TablerExclamationCircleFilled class="inline h-[1em] w-[1em] align-middle" />
      </span>
    {:else if state === FormState.Success}
      <span class="text-lg text-success">
        <TablerCircleCheckFilled class="inline h-[1em] w-[1em] align-middle" />
      </span>
    {/if}
    {@render children?.()}
  </p>
{/if}
