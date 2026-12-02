<script lang="ts">
  import GroupsList from "../groups-list.svelte";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

<GroupsList groups={data.groups} demo />
