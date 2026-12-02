<script lang="ts">
  import GroupView from "../../../g/[code]/group-view.svelte";
  import { APP_NAME } from "#lib/meta.ts";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

<svelte:head>
  <title>{data.joined.group.name} - {APP_NAME}</title>
  <meta property="og:title" content="{data.joined.group.name} - {APP_NAME}" />
</svelte:head>

{#key data.joined.group.code}
  <GroupView joined={data.joined} />
{/key}
