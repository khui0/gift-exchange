<script lang="ts">
  import EditGroupModal from "#lib/components/group/edit-group-modal.svelte";
  import Confirm from "#lib/components/ui/confirm.svelte";
  import Dropdown from "#lib/components/ui/dropdown.svelte";
  import Modal from "#lib/components/ui/modal.svelte";
  import { APP_NAME } from "#lib/meta.ts";
  import { type JoinedGroup } from "#lib/types.ts";
  import { deleteGroup, generateMatches, leaveGroup, resetMatches } from "./group-actions";

  let { joined }: { joined: JoinedGroup } = $props();

  let inviteModal = <Modal>$state();
  let editGroupModal = <EditGroupModal>$state();
  let deleteGroupConfirm = <Confirm>$state();
  let leaveGroupConfirm = <Confirm>$state();
  let generateMatchesConfirm = <Confirm>$state();
  let resetMatchesConfirm = <Confirm>$state();

  const shareUrl = $derived(window.location.origin + "/g/" + joined.group.code);

  async function share() {
    const data: ShareData = {
      text: `Join my ${APP_NAME} group!`,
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
  <div class="flex flex-wrap gap-2"></div>
  <div class="flex flex-wrap gap-2">
    {#if joined.isOwner}
      {#if !joined.group.closed}
        <button class="btn btn-accent" onclick={generateMatchesConfirm.prompt}>
          Generate Matches
        </button>
      {:else}
        <button class="btn" onclick={resetMatchesConfirm.prompt}>Reset Matches</button>
      {/if}
      <button class="btn" onclick={share}>Invite</button>
      <Dropdown align="end">
        Manage Group
        {#snippet body()}
          <div class="flex w-full flex-col gap-2">
            <button
              class="btn"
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
            <button class="btn" onclick={deleteGroupConfirm.prompt}>Delete Group</button>
          </div>
        {/snippet}
      </Dropdown>
    {:else}
      <button class="btn" onclick={share}>Invite</button>
      <button class="btn" onclick={leaveGroupConfirm.prompt}>Leave Group</button>
    {/if}
  </div>
</div>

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

<EditGroupModal code={joined.group.code} bind:this={editGroupModal} />

<Confirm
  bind:this={deleteGroupConfirm}
  title="Delete this group?"
  body="This action is irreversible. Everyone will be removed from the group"
  action="Delete"
  destructive
  onaccept={() => {
    if (!joined.isOwner) return;
    deleteGroup(joined.group.code);
  }}
/>
<Confirm
  bind:this={leaveGroupConfirm}
  title="Leave this group?"
  body="You will not be able to rejoin once matches are picked"
  action="Leave"
  destructive
  onaccept={() => {
    leaveGroup(joined.group.code, joined.self.id);
  }}
></Confirm>

<Confirm
  bind:this={generateMatchesConfirm}
  title="Generate matches?"
  body="This will generate random matches and notify all members via email. Make sure your restrictions are properly set before doing so"
  action="Generate"
  onaccept={async () => {
    if (!joined.isOwner) return;
    generateMatches(joined.group.code);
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
    resetMatches(joined.group.code);
  }}
></Confirm>
