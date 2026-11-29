<script lang="ts">
  import EditMessageModal from "#lib/components/group/edit-message-modal.svelte";
  import UserCard from "#lib/components/group/user-card.svelte";
  import type { JoinedGroup } from "#lib/types.ts";

  let {
    joined,
  }: {
    joined: JoinedGroup;
  } = $props();

  let editMessageModal = <EditMessageModal>$state();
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
  </UserCard>
</ul>

<EditMessageModal code={joined.group.code} bind:this={editMessageModal} />
