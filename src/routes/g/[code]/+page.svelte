<script lang="ts">
  import { APP_NAME } from "#lib/meta.js";
  import type { PageProps } from "./$types";
  import Anonymous from "./anonymous.svelte";
  import GroupView from "./group-view.svelte";

  let { data }: PageProps = $props();
</script>

<svelte:head>
  <title>
    {data.joined ? `${data.joined.group.name} - ${APP_NAME}` : `Join ${data.name} on ${APP_NAME}`}
  </title>
  <meta
    property="og:title"
    content={data.joined
      ? `${data.joined.group.name} - ${APP_NAME}`
      : `Join ${data.name} on ${APP_NAME}`}
  />
</svelte:head>

{#if !data.joined}
  <Anonymous {...data} />
{:else}
  <GroupView joined={data.joined} />
{/if}
