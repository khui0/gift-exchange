<script lang="ts">
  import { authClient } from "#lib/auth-client.js";
  import CreateGroupModal from "#lib/components/group/create-group-modal.svelte";
  import JoinGroupModal from "#lib/components/group/join-group-modal.svelte";
  import { APP_NAME } from "#lib/meta.js";
  import { resolve } from "$app/paths";
  import dayjs from "dayjs";
  import relativeTime from "dayjs/plugin/relativeTime";
  import TablerLock from "~icons/tabler/lock";
  import TablerPencil from "~icons/tabler/pencil";
  import TablerPlus from "~icons/tabler/plus";
  import type { PageProps } from "./$types";
  dayjs.extend(relativeTime);

  let { data }: PageProps = $props();

  const session = authClient.useSession();

  let createGroupModal = <CreateGroupModal>$state();
  let joinGroupModal = <JoinGroupModal>$state();
</script>

<svelte:head>
  <title>{APP_NAME}</title>
  <meta property="og:title" content={APP_NAME} />
</svelte:head>

{#if $session.data === null}
  <div class="mb-2 text-sm">
    <p>General purpose gift exchange matcher ❄️</p>
    <p>
      <a
        href="https://github.com/khui0/swap.ts"
        target="_blank"
        rel="noopener noreferrer"
        class="link">GitHub</a
      >
    </p>
  </div>
  <div class="flex gap-2">
    <a class="btn btn-primary" href={resolve("/(auth)/sign-up")}>Get Started</a>
    <a class="btn btn-ghost" href={resolve("/(auth)/sign-in")}>Sign into existing account</a>
  </div>
{:else}
  <ul class="flex flex-col gap-2">
    {#if data.groups?.length || 0 > 0}
      {#each data.groups as group (group.code)}
        <a
          class="flex h-20 flex-col justify-between rounded-field bg-base-200 px-4 py-3"
          href={resolve("/g/[code]", { code: group.code })}
        >
          <div class="grid grid-cols-[1fr_auto] items-start gap-2">
            <div class="flex items-center gap-2 overflow-hidden">
              <h2
                class="overflow-hidden text-2xl text-ellipsis whitespace-nowrap text-base-content"
              >
                {group.name}
              </h2>
              {#if group.closed}
                <span class="inline-flex text-xl"><TablerLock /></span>
              {/if}
            </div>
            <p class="container-badge shrink-0">
              Updated {dayjs(group.updatedAt).from(dayjs())}
            </p>
          </div>
          <div class="grid grid-cols-[1fr_auto] gap-2 text-base-content/80">
            <p class="overflow-hidden text-sm text-ellipsis whitespace-nowrap">
              {group.description}
            </p>
            <p class="overflow-hidden text-sm text-ellipsis whitespace-nowrap">{group.owner}</p>
          </div>
        </a>
      {/each}
    {:else}
      <div class="flex h-20 items-center justify-center container-dotted p-4">
        <p class="text-sm font-medium text-base-content/50">You aren't in any groups</p>
      </div>
    {/if}
  </ul>
  <div class="grid grid-cols-2 gap-2">
    <button class="btn" onclick={joinGroupModal.show}>
      <TablerPlus />
      Join Group
    </button>
    <button class="btn" onclick={createGroupModal.show}>
      <TablerPencil />
      Create Group
    </button>
  </div>
{/if}

<CreateGroupModal bind:this={createGroupModal} />

<JoinGroupModal bind:this={joinGroupModal} />