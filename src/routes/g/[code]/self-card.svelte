<script lang="ts">
  import EditMessageModal from "#lib/components/group/edit-message-modal.svelte";
  import EditRestrictionsModal from "#lib/components/group/edit-restrictions-modal.svelte";
  import UserCard from "#lib/components/group/user-card.svelte";
  import ContextMenu from "#lib/components/ui/context-menu.svelte";
  import type { JoinedGroup } from "#lib/types.ts";
  import DotsVerticalIcon from "~icons/tabler/dots-vertical";

  let {
    joined,
  }: {
    joined: JoinedGroup;
  } = $props();

  let editMessageModal = <EditMessageModal>$state();
  let editRestrictionsModal = <EditRestrictionsModal>$state();
</script>

<ul class="mt-3">
  <UserCard name={joined.self.name} owner={joined.self.id === joined.group.owner?.id}>
    <button
      class="btn"
      onclick={() => {
        editMessageModal.show(joined.self.message);
      }}
    >
      Edit Message
    </button>
    {#if joined.isOwner}
      <ContextMenu square type="ghost" align="end">
        <DotsVerticalIcon />
        {#snippet body()}
          <button
            onclick={() => {
              editRestrictionsModal.show(joined.self);
            }}
          >
            Exclude Recipients
          </button>
        {/snippet}
      </ContextMenu>
    {/if}
  </UserCard>
</ul>

<EditMessageModal code={joined.group.code} bind:this={editMessageModal} />

{#if joined.restrictions}
  <EditRestrictionsModal
    code={joined.group.code}
    members={joined.members}
    restrictions={joined.restrictions}
    closed={joined.group.closed || false}
    bind:this={editRestrictionsModal}
  />
{/if}
