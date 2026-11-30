<script lang="ts">
  import type { Snippet } from "svelte";
  import CrownFilledIcon from "~icons/tabler/crown-filled";
  import Truncate from "../ui/truncate.svelte";

  let {
    name,
    owner,
    children,
  }: {
    name: string;
    owner?: boolean;
    children?: Snippet;
  } = $props();
</script>

<li class="flex flex-wrap items-center justify-between rounded-box bg-base-200 p-2">
  <div class="flex items-center gap-2 px-1 wrap-anywhere">
    {#if owner}
      <span title="Group Owner"><CrownFilledIcon /></span>
    {/if}
    <p class="text-lg font-semibold"><Truncate maxLength={30} value={name} /></p>
  </div>
  <div class="flex flex-wrap items-center">
    {@render children?.()}
  </div>
</li>
