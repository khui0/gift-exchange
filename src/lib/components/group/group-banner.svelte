<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    name,
    description,
    pattern = 1,
    children,
  }: {
    name: string;
    description?: string;
    pattern?: number;
    children?: Snippet;
  } = $props();
</script>

<div class="relative h-40 overflow-hidden rounded-box bg-base-300 inner:rounded-field">
  {#if children}
    {@render children?.()}
  {:else}
    <div class="h-full w-full pattern-{pattern}"></div>
  {/if}
  <div class="absolute inset-0 z-10 bg-linear-0 from-black/80 to-transparent to-50%"></div>
  <div class="absolute inset-0 z-20 flex h-full flex-col justify-end px-3 py-2 text-white">
    <h2 class="overflow-hidden text-2xl text-ellipsis whitespace-nowrap">
      {name}
    </h2>
    {#if description}
      <p class="overflow-hidden text-ellipsis whitespace-nowrap">
        {description}
      </p>
    {/if}
  </div>
</div>
