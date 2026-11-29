<script lang="ts">
  import Dropdown from "#lib/components/ui/dropdown.svelte";
  import type { Snippet } from "svelte";

  let {
    align,
    type,
    square,
    size,
    body: bodySnippet,
    children,
  }: {
    align?: "start" | "center" | "end";
    type?: "accent" | "ghost";
    square?: boolean;
    size?: "xs" | "sm" | "md";
    body?: Snippet;
    children?: Snippet;
  } = $props();
</script>

<Dropdown {align} {type} noPadding widthFit {square} {size}>
  {@render children?.()}
  {#snippet body()}
    <div class="context-menu flex w-fit flex-col py-2 text-start">
      {@render bodySnippet?.()}
    </div>
  {/snippet}
</Dropdown>

<style>
  @reference "#app.css";

  .context-menu > :global(*) {
    @apply btn shrink-0 justify-start rounded-none btn-ghost text-start text-nowrap;
  }
</style>
