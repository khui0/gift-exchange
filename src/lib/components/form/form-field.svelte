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

<label class="mt-3 flex w-full flex-col gap-2">
  <span class="font-semibold">{title}</span>
  {@render children?.()}
</label>
{#if description}
  <p class="mt-1 text-sm text-base-content/50">{description}</p>
{/if}
