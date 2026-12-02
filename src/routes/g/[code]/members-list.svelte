<script lang="ts">
  import { getDemo } from "#lib/demo/context.ts";
  import FormStatus from "#lib/components/form/form-status.svelte";
  import EditRestrictionsModal from "#lib/components/group/edit-restrictions-modal.svelte";
  import UserCard from "#lib/components/group/user-card.svelte";
  import Confirm from "#lib/components/ui/confirm.svelte";
  import ContextMenu from "#lib/components/ui/context-menu.svelte";
  import { FormState, type JoinedGroup } from "#lib/types.ts";
  import DotsVerticalIcon from "~icons/tabler/dots-vertical";
  import { removeUser } from "./group-actions";
  import BookmarkHeartIcon from "~icons/tabler/bookmark-heart";
  import ViewWishlistModal from "#lib/components/group/view-wishlist-modal.svelte";

  const demo = getDemo();

  let {
    joined,
  }: {
    joined: JoinedGroup;
  } = $props();

  let viewWishlistModal = <ViewWishlistModal>$state();
  let editRestrictionsModal = <EditRestrictionsModal>$state();
  let deleteUserConfirm = <Confirm>$state();

  let formState = $state(FormState.Idle);
  let statusMessage = $state("");

  async function removeMember(userId: string) {
    if (demo || formState === FormState.Pending) return;
    formState = FormState.Pending;
    statusMessage = "";
    try {
      await removeUser(joined.group.code, userId);
      formState = FormState.Idle;
    } catch (error) {
      formState = FormState.Error;
      statusMessage = error instanceof Error ? error.message : "Unable to remove this member.";
    }
  }

  let currentUserIdToRemove: { id: string; name: string } | null = $state(null);
</script>

<ul class="mt-5 flex flex-col gap-2">
  {#each joined.members.filter((m) => m.id !== joined.self.id) as member (member.id)}
    <UserCard name={member.name} owner={member.id === joined.group.owner?.id}>
      <button
        class="btn btn-square btn-ghost"
        aria-label="View wishlist"
        onclick={() => {
          viewWishlistModal.show(member.id, member.name);
        }}
      >
        <BookmarkHeartIcon />
      </button>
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
              disabled={joined.self.id === member.id || formState === FormState.Pending}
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
<FormStatus state={formState}>{statusMessage}</FormStatus>

<ViewWishlistModal bind:this={viewWishlistModal} code={joined.group.code} />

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
    removeMember(currentUserIdToRemove.id);
    currentUserIdToRemove = null;
  }}
/>
