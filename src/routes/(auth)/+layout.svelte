<script lang="ts">
  import type { Snippet } from "svelte";

  let { children }: { children?: Snippet } = $props();
</script>

<div class="flex w-full flex-1 flex-col items-center justify-center">
  <form
    class="flex w-full max-w-md flex-col items-start gap-2"
    onsubmit={(e) => {
      e.preventDefault();
    }}
  >
    {@render children?.()}
  </form>
</div>
