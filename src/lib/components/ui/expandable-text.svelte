<script lang="ts">
  import { onMount } from "svelte";

  let {
    lines = 4,
    value = $bindable(""),
  }: {
    lines?: number;
    value: string;
  } = $props();

  const HARD_MAX_LINES = 16;

  let container = <HTMLElement>$state();

  let lineHeight: number = $state(24);
  const maxHeight = $derived(lineHeight * lines);

  let expanded: boolean = $state(false);
  let scrollHeight = $state(0);
  const overflow: boolean = $derived(scrollHeight > maxHeight);

  onMount(() => {
    const computedLineHeight = window.getComputedStyle(container).lineHeight;
    lineHeight = parseInt(computedLineHeight.match(/([0-9]+)px/)?.[1] || "24");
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

<p
  bind:this={container}
  class={{
    "overflow-hidden whitespace-pre-line": true,
    "overflow-y-auto": expanded,
  }}
  style="max-height: {expanded ? HARD_MAX_LINES * lineHeight : maxHeight}px;"
>
  {value.trim()}
</p>
{#if overflow}
  <button
    class="mt-1 w-fit cursor-pointer text-start text-base-content/50"
    onclick={() => {
      expanded = !expanded;
    }}
  >
    {overflow && !expanded ? "Read more" : "Show less"}
  </button>
{/if}
