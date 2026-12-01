<script lang="ts">
  import DemoLayout from "../../src/routes/demo/+layout.svelte";
  import GroupView from "../../src/routes/g/[code]/group-view.svelte";
  import type { JoinedGroup } from "#lib/types.ts";

  let { joined }: { joined: JoinedGroup } = $props();
</script>

<DemoLayout>
  <GroupView {joined} />
</DemoLayout>
