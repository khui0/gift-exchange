<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    name,
    message,
    children,
  }: {
    name: string;
    message: string;
    children?: Snippet;
  } = $props();
</script>

<li class="flex flex-wrap items-center justify-between rounded-box bg-base-200 px-3 py-2">
  <div>
    <p class="text-lg font-semibold">{name}</p>
    <p class="text-sm">{message}</p>
  </div>
  <div class="flex flex-wrap items-center gap-2">
    {@render children?.()}
  </div>
</li>
