<script lang="ts">
  let {
    lines = 4,
    value = $bindable(""),
  }: {
    lines?: number;
    value: string;
  } = $props();

  const HARD_MAX_LINES = 16;

  let container: HTMLElement | undefined;

  let lineHeight: number = $state(24);
  const maxHeight = $derived(lineHeight * lines);

  let expanded: boolean = $state(false);
  let scrollHeight = $state(0);
  const overflow: boolean = $derived(scrollHeight > maxHeight);

  function attachText(element: HTMLElement) {
    container = element;
    const resizeObserver = new ResizeObserver(calculateScrollHeight);
    const mutationObserver = new MutationObserver(calculateScrollHeight);
    resizeObserver.observe(element);
    mutationObserver.observe(element, { childList: true, characterData: true, subtree: true });
    calculateScrollHeight();

    return () => {
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      container = undefined;
    };
  }

  $effect(() => {
    if (!expanded && container) {
      container.scrollTop = 0;
    }
  });

  function calculateScrollHeight() {
    if (container) {
      const computedLineHeight = window.getComputedStyle(container).lineHeight;
      lineHeight = parseFloat(computedLineHeight) || 24;
      scrollHeight = container.scrollHeight;
    }
  }
</script>

<svelte:window onresize={calculateScrollHeight} />

<p
  {@attach attachText}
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
