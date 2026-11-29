<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    action = "View More",
    maxHeight = 500,
    children,
  }: {
    action?: string;
    maxHeight?: number;
    children?: Snippet;
  } = $props();

  let expanded: boolean = $state(false);
  let scrollHeight = $state(0);
  let container = <HTMLElement>$state();

  $effect(() => {
    if (container) {
      scrollHeight = container.scrollHeight;
    }
  });

  const overflow: boolean = $derived(scrollHeight > maxHeight);
</script>

<div
  bind:this={container}
  class={{
    relative: true,
    "overflow-hidden": !expanded && overflow,
    "max-h-none!": expanded,
  }}
  style="max-height: {maxHeight || 0}px;"
>
  {@render children?.()}
  {#if overflow && !expanded}
    <div
      class="absolute bottom-0 left-0 flex w-full justify-center bg-linear-0 from-base-100 from-50% to-transparent pt-3"
    >
      <button
        class="btn btn-ghost btn-sm"
        onclick={() => {
          expanded = true;
        }}
      >
        {action}
      </button>
    </div>
  {/if}
</div>
