<script lang="ts">
  import { authClient } from "#lib/auth-client.ts";
  import EditRestrictionsModal from "#lib/components/group/edit-restrictions-modal.svelte";
  import Confirm from "#lib/components/ui/confirm.svelte";
  import UserCard from "#lib/components/group/user-card.svelte";
  import type { JoinedGroup } from "#lib/types.ts";
  import { removeUser } from "./group-actions";
  import ContextMenu from "#lib/components/ui/context-menu.svelte";
  import DotsVerticalIcon from "~icons/tabler/dots-vertical";

  let {
    joined,
  }: {
    joined: JoinedGroup;
  } = $props();

  const session = authClient.useSession();

  let editRestrictionsModal = <EditRestrictionsModal>$state();
  let deleteUserConfirm = <Confirm>$state();

  let currentUserIdToRemove: { id: string; name: string } | null = $state(null);
</script>

<ul class="mt-3 flex flex-col gap-2">
  {#each joined.members.filter((m) => m.id !== $session.data?.user.id) as member (member.id)}
    <UserCard name={member.name}>
      {#if joined.isOwner}
        <ContextMenu square type="ghost" align="end">
          <DotsVerticalIcon />
          {#snippet body()}
            <button
              onclick={() => {
                editRestrictionsModal.show(member);
              }}
            >
              Exclude Recipients
            </button>
            <button
              disabled={joined.self.id === member.id}
              onclick={() => {
                currentUserIdToRemove = member;
                deleteUserConfirm.prompt();
              }}
            >
              Kick
            </button>
          {/snippet}
        </ContextMenu>
      {/if}
    </UserCard>
  {/each}
</ul>

{#if joined.restrictions}
  <EditRestrictionsModal
    code={joined.group.code}
    members={joined.members}
    restrictions={joined.restrictions}
    closed={joined.group.closed || false}
    bind:this={editRestrictionsModal}
  />
{/if}

<Confirm
  bind:this={deleteUserConfirm}
  title="Kick {currentUserIdToRemove?.name}?"
  body="They will not be notified"
  action="Remove"
  destructive
  onaccept={() => {
    if (currentUserIdToRemove === null) return;
    removeUser(joined.group.code || "", currentUserIdToRemove.id);
    currentUserIdToRemove = null;
  }}
/>
