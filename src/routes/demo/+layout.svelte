<script lang="ts">
  import { setDemo } from "#lib/demo/context.ts";
  import { wishlists } from "#lib/demo/data.ts";
  import type { Snippet } from "svelte";

  let { children }: { children: Snippet } = $props();
  setDemo({ wishlists });
</script>

{@render children()}
