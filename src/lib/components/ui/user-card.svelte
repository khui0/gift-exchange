<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    name,
    children,
  }: {
    name: string;
    children?: Snippet;
  } = $props();
</script>

<li class="flex flex-wrap items-center justify-between rounded-box bg-base-200 p-2">
  <div class="px-1">
    <p class="text-lg font-semibold">{name}</p>
  </div>
  <div class="flex flex-wrap items-center gap-2">
    {@render children?.()}
  </div>
</li>
