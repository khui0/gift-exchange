<script lang="ts">
  import { onMount, type Snippet } from "svelte";

  let {
    maxHeight = 480,
    children,
  }: {
    maxHeight?: number;
    children?: Snippet;
  } = $props();

  let container = <HTMLElement>$state();

  let expanded: boolean = $state(false);
  let scrollHeight = $state(0);
  const overflow: boolean = $derived(scrollHeight > maxHeight);

  onMount(() => {
    calculateScrollHeight();
  });

  $effect(() => {
    if (!expanded) {
      container.scrollTop = 0;
    }
  });

  async function calculateScrollHeight() {
    if (container) {
      expanded = true;
      scrollHeight = container.scrollHeight;
      expanded = false;
    }
  }
</script>

<svelte:window onresize={calculateScrollHeight} />

<div
  bind:this={container}
  class={{
    "relative pb-10": true,
    "overflow-hidden": !expanded && overflow,
    "max-h-none!": expanded,
  }}
  style="max-height: {maxHeight || 0}px;"
>
  {@render children?.()}
  {#if overflow}
    <div
      class="absolute bottom-0 left-0 flex h-10 w-full items-end justify-center bg-linear-0 from-base-100 from-50% to-transparent"
    >
      <button
        class="btn btn-ghost btn-sm"
        onclick={() => {
          expanded = !expanded;
        }}
      >
        {expanded ? "Show Less" : "Show More"}
      </button>
    </div>
  {/if}
</div>
