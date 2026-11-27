<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    title,
    description,
    children,
  }: {
    title: string;
    description?: string;
    children?: Snippet;
  } = $props();
</script>

<label class="mt-3 flex w-full flex-col gap-1">
  <span class="mb-1 font-semibold">{title}</span>
  {@render children?.()}
  {#if description}
    <p class="text-sm text-base-content/50">{description}</p>
  {/if}
</label>
