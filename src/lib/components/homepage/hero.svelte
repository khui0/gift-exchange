<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    pattern = 1,
    children,
  }: {
    pattern?: number;
    children?: Snippet;
  } = $props();
</script>

<div class="relative h-full overflow-hidden rounded-box">
  <div class="h-full w-full pattern-{pattern}"></div>
  <!-- <div class="absolute inset-0 z-10 bg-linear-0 from-black/80 to-transparent to-50%"></div> -->
  <div class="absolute inset-0 z-20 flex h-full flex-col justify-end px-3 py-2 text-white">
    {@render children?.()}
  </div>
</div>
