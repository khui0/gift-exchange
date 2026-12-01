<script lang="ts">
  import DemoLayout from "../../src/routes/demo/+layout.svelte";
  import GroupView from "../../src/routes/g/[code]/group-view.svelte";
  import type { JoinedGroup } from "#lib/types.ts";
  import { createDemoData } from "#lib/demo/data.ts";

  let { joined }: { joined: JoinedGroup } = $props();
  const data = createDemoData();
</script>

<DemoLayout {data}>
  <GroupView {joined} />
</DemoLayout>
