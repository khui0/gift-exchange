<script lang="ts">
  import { authClient } from "#lib/auth-client.ts";
  import GroupsList from "./groups-list.svelte";
  import { APP_NAME } from "#lib/meta.js";
  import type { PageProps } from "./$types";
  import Homepage from "./homepage.svelte";

  let { data }: PageProps = $props();

  const session = authClient.useSession();
</script>

<svelte:head>
  <title>{APP_NAME}</title>
  <meta property="og:title" content={APP_NAME} />
</svelte:head>

{#if $session.data !== null}
  <GroupsList groups={data.groups} />
{:else}
  <Homepage />
{/if}
