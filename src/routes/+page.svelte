<script lang="ts">
  import { authClient } from "#lib/auth-client.ts";
  import GroupCard from "#lib/components/group/group-card.svelte";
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
  <h2 class="mt-5">Open groups</h2>
  <p class="text-sm text-base-content/50">Matches have not been picked yet</p>
  <ul class="mt-5 flex flex-col gap-2">
    {#if data.groups?.filter((g) => !g.archived).some((g) => !g.closed)}
      {#each data.groups?.filter((g) => !g.closed && !g.archived) as group (group.code)}
        <GroupCard {group} />
      {/each}
    {:else}
      <div class="flex items-center justify-center container-dotted p-4 text-center">
        <p class="text-base-content/50">Create a group or join an existing one</p>
      </div>
    {/if}
  </ul>
  {#if data.groups?.filter((g) => !g.archived).some((g) => g.closed)}
    <h2 class="mt-5">Closed groups</h2>
    <p class="text-sm text-base-content/50">Matches have already been picked</p>
    <ul class="mt-5 flex flex-col gap-2">
      {#each data.groups?.filter((g) => g.closed && !g.archived) as group (group.code)}
        <GroupCard {group} />
      {/each}
    </ul>
  {/if}
  {#if data.groups?.some((g) => g.archived)}
    <h2 class="mt-5">Archived groups</h2>
    <p class="text-sm text-base-content/50">These groups are read only</p>
    <ul class="mt-5 flex flex-col gap-2">
      {#each data.groups?.filter((g) => g.archived) as group (group.code)}
        <GroupCard {group} />
      {/each}
    </ul>
  {/if}
{:else}
  <Homepage />
{/if}
