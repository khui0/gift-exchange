<script lang="ts">
  import type { Snippet } from "svelte";

  let { children }: { children?: Snippet } = $props();
</script>

<div class="flex w-full flex-1 flex-col items-center justify-center">
  <div class="w-full max-w-md">
    {@render children?.()}
  </div>
</div>
