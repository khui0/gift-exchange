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
    <div
      class="flex w-full flex-col py-2 text-start [&>button]:btn [&>button]:justify-start [&>button]:rounded-none [&>button]:btn-ghost"
    >
      {@render children?.()}
    </div>
  {/snippet}
</Dropdown>
