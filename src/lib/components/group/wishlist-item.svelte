<script lang="ts">
  import type { Snippet } from "svelte";
  import ExpandableText from "../ui/expandable-text.svelte";
  import DotsVerticalIcon from "~icons/tabler/dots-vertical";
  import type { WishlistItem } from "#lib/types.ts";
  import ContextMenu from "../ui/context-menu.svelte";

  let {
    item,
    children,
  }: {
    item: WishlistItem;
    children?: Snippet;
  } = $props();
</script>

<li class="grid w-full grid-cols-[1fr_auto] gap-2 rounded-box bg-base-200 p-2">
  <div class="flex flex-col overflow-hidden pl-1">
    <p class="text-lg font-semibold">{item.name}</p>
    <p
      class="max-w-full overflow-hidden text-sm text-ellipsis whitespace-nowrap text-base-content/50"
    >
      {#if item.url}
        <a href={item.url} target="_blank" rel="external noopener noreferrer">{item.url}</a>
      {:else}
        No URL
      {/if}
    </p>
    {#if item.notes}
      <div class="mt-1 *:text-sm">
        <ExpandableText lines={2} value={item.notes} />
      </div>
    {/if}
  </div>
  {#if children}
    <div>
      <ContextMenu type="ghost" square align="end">
        <DotsVerticalIcon />
        {#snippet body()}
          {@render children?.()}
        {/snippet}
      </ContextMenu>
    </div>
  {/if}
</li>
