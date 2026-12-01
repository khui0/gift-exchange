<script lang="ts">
  import { getDemo } from "#lib/demo/context.ts";
  import FormStatus from "#lib/components/form/form-status.svelte";
  import CreatePostModal from "#lib/components/group/create-post-modal.svelte";
  import EditGroupModal from "#lib/components/group/edit-group-modal.svelte";
  import WishlistModal from "#lib/components/group/wishlist-modal.svelte";
  import Confirm from "#lib/components/ui/confirm.svelte";
  import ContextMenu from "#lib/components/ui/context-menu.svelte";
  import Modal from "#lib/components/ui/modal.svelte";
  import { FormState, type JoinedGroup } from "#lib/types.ts";
  import {
    deleteGroup,
    generateMatches,
    leaveGroup,
    resetMatches,
    retryNotifications,
    type GroupActionResult,
  } from "./group-actions";
  import MessageIcon from "~icons/tabler/message";
  import { page } from "$app/state";
  import BookmarkHeartIcon from "~icons/tabler/bookmark-heart";

  const demo = getDemo();

  let { joined }: { joined: JoinedGroup } = $props();

  let inviteModal = <Modal>$state();
  let createPostModal = <CreatePostModal>$state();
  let wishlistModal = <WishlistModal>$state();
  let editGroupModal = <EditGroupModal>$state();
  let deleteGroupConfirm = <Confirm>$state();
  let leaveGroupConfirm = <Confirm>$state();
  let generateMatchesConfirm = <Confirm>$state();
  let resetMatchesConfirm = <Confirm>$state();

  const shareUrl = $derived(page.url.origin + (demo ? "/demo/g/" : "/g/") + joined.group.code);

  let formState = $state(FormState.Idle);
  let statusMessage = $state("");

  async function runAction(action: () => Promise<GroupActionResult | void>) {
    if (demo || formState === FormState.Pending) return;
    formState = FormState.Pending;
    statusMessage = "";
    try {
      const result = await action();
      formState = result?.warning ? FormState.Error : FormState.Success;
      statusMessage = result?.warning || "Success";
    } catch (error) {
      formState = FormState.Error;
      statusMessage = error instanceof Error ? error.message : "Unable to complete this action.";
    }
  }

  async function share() {
    const data: ShareData = {
      url: shareUrl,
    };

    if (navigator.share && navigator.canShare(data)) {
      navigator.share(data);
    } else {
      inviteModal.show();
    }
  }
</script>

<div class="mt-2 flex flex-wrap justify-between gap-2">
  <div class="flex flex-wrap gap-2">
    <button class="btn btn-accent" onclick={createPostModal.show} disabled={joined.archived}>
      <MessageIcon />
      Create Post
    </button>
    <button class="btn" onclick={wishlistModal.show} disabled={joined.archived}>
      <BookmarkHeartIcon />
      Wishlist
    </button>
  </div>
  <div class="flex flex-wrap gap-2">
    {#if joined.isOwner}
      {#if !joined.group.closed}
        <button
          class="btn btn-accent"
          onclick={generateMatchesConfirm.prompt}
          disabled={formState === FormState.Pending}
        >
          Generate Matches
        </button>
      {/if}
      <button class="btn" onclick={share}>Invite</button>
      <ContextMenu align="end">
        Manage Group
        {#snippet body()}
          {#if joined.group.closed}
            <button onclick={resetMatchesConfirm.prompt} disabled={formState === FormState.Pending}
              >Reset Matches</button
            >
            <button
              onclick={() => runAction(() => retryNotifications(joined.group.code))}
              disabled={!!demo || formState === FormState.Pending}>Retry Notifications</button
            >
          {/if}
          <button
            onclick={() => {
              editGroupModal.show(
                joined.group.name,
                joined.group.description,
                joined.group.pattern || 1,
              );
            }}
          >
            Edit Details
          </button>
          <button onclick={deleteGroupConfirm.prompt}>Delete Group</button>
        {/snippet}
      </ContextMenu>
    {:else}
      <button class="btn" onclick={share}>Invite</button>
      <button class="btn" onclick={leaveGroupConfirm.prompt} disabled={joined.group.closed}>
        Leave Group
      </button>
    {/if}
  </div>
</div>
{#if formState !== FormState.Idle}
  <div class="mt-2">
    <FormStatus state={formState}>{statusMessage}</FormStatus>
  </div>
{/if}

<Modal bind:this={inviteModal} title="Invite others">
  <label class="input w-full input-xl">
    <input type="text" readonly value={joined.group.code} />
  </label>
  {#snippet buttons()}
    <button class="btn">Cancel</button>
    <button
      class="btn btn-accent"
      onclick={() => {
        navigator.clipboard.writeText(shareUrl);
      }}
    >
      Copy Link
    </button>
  {/snippet}
</Modal>

<CreatePostModal bind:this={createPostModal} code={joined.group.code} />

<WishlistModal bind:this={wishlistModal} {joined} />

<EditGroupModal bind:this={editGroupModal} code={joined.group.code} />

<Confirm
  bind:this={deleteGroupConfirm}
  title="Delete this group?"
  body="This action is irreversible. Everyone will be removed from the group"
  action="Delete"
  destructive
  onaccept={() => {
    if (!joined.isOwner) return;
    runAction(() => deleteGroup(joined.group.code));
  }}
/>

<Confirm
  bind:this={leaveGroupConfirm}
  title="Leave this group?"
  body="You won't be able to rejoin if matches are chosen"
  action="Leave"
  destructive
  onaccept={() => {
    runAction(() => leaveGroup(joined.group.code, joined.self.id));
  }}
></Confirm>

<Confirm
  bind:this={generateMatchesConfirm}
  title="Generate matches?"
  body="All members will be notified via email. Ensure restrictions are correct before proceeding"
  action="Generate"
  onaccept={async () => {
    if (!joined.isOwner) return;
    runAction(() => generateMatches(joined.group.code));
  }}
></Confirm>

<Confirm
  bind:this={resetMatchesConfirm}
  title="Reset matches?"
  body="This will reopen the group, allowing anyone to join. Members will no longer be able to see their existing recipient"
  action="Reset"
  destructive
  onaccept={() => {
    if (!joined.isOwner) return;
    runAction(() => resetMatches(joined.group.code));
  }}
></Confirm>
