<script lang="ts">
  import Dropdown from "#lib/components/ui/dropdown.svelte";
  import type { Snippet } from "svelte";

  let {
    title,
    align,
    type,
    children,
  }: {
    title: string;
    align?: "start" | "center" | "end";
    type?: "accent" | "ghost";
    children?: Snippet;
  } = $props();
</script>

<Dropdown {align} {type} noPadding widthFit>
  {title}
  {#snippet body()}
    <div class="context-menu flex w-fit flex-col py-2 text-start">
      {@render children?.()}
    </div>
  {/snippet}
</Dropdown>

<style>
  @reference "#app.css";

  .context-menu > :global(*) {
    @apply btn shrink-0 justify-start rounded-none btn-ghost text-start text-nowrap;
  }
</style>
