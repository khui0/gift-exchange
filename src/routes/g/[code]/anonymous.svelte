<script lang="ts">
  import GroupBanner from "#lib/components/group/group-banner.svelte";
  import { authClient } from "#lib/auth-client.js";
  import { APP_NAME } from "#lib/meta.ts";
  import { resolve } from "$app/paths";
  import { refreshAll } from "$app/navigation";

  let {
    name,
    description,
    pattern = 1,
    code,
    closed,
    archived,
  }: {
    name: string;
    description: string;
    pattern: number;
    code: string;
    closed: boolean;
    archived?: boolean;
  } = $props();

  const session = authClient.useSession();
</script>

<GroupBanner {name} {description} {pattern} />
<div class="mt-5 flex flex-col items-center gap-5 text-center">
  {#if !archived}
    {#if $session.data === null}
      <p>Create a {APP_NAME} account to join this group</p>
      <div class="flex gap-2">
        <a
          class="btn btn-accent"
          href={resolve(`/(auth)/register?${new URLSearchParams({ code })}`)}
        >
          Get Started
        </a>
        <a class="btn btn-ghost" href={resolve(`/(auth)/login?${new URLSearchParams({ code })}`)}>
          Sign into existing account
        </a>
      </div>
    {:else if !closed}
      <p>This group is open! Join before matches are picked</p>
      <button
        class="btn btn-accent"
        onclick={async () => {
          const response = await fetch(`/api/group/${code}/user`, {
            method: "POST",
          });
          if (response.ok) {
            refreshAll();
          }
        }}
      >
        Join Group
      </button>
    {:else}
      <button class="btn" disabled>Group Closed</button>
    {/if}
  {:else}
    <p>This group is archived</p>
  {/if}
</div>
