<script lang="ts">
  import { setDemo } from "#lib/demo/context.ts";
  import type { Snippet } from "svelte";
  import type { LayoutData } from "./$types";

  let { children, data }: { children: Snippet; data: LayoutData } = $props();
  setDemo({
    get wishlists() {
      return data.wishlists;
    },
  });
</script>

{@render children()}
