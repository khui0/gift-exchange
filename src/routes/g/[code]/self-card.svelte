<script lang="ts">
  import { authClient } from "#lib/auth-client.ts";
  import EditMessageModal from "#lib/components/group/edit-message-modal.svelte";
  import UserCard from "#lib/components/ui/user-card.svelte";
  import type { JoinedGroup } from "#lib/types.ts";

  let {
    joined,
  }: {
    joined: JoinedGroup;
  } = $props();

  const session = authClient.useSession();

  let editMessageModal = <EditMessageModal>$state();
  let self = $derived(joined.members.find((m) => m.id === $session.data?.user.id));
</script>

<ul class="mt-3">
  <UserCard
    name={$session.data?.user.name || ""}
    message={self?.hiddenMessage ? "Message hidden" : self?.message || "No message"}
  >
    <button
      class="btn"
      onclick={() => {
        editMessageModal.show(joined.self.message || "", joined.self.hiddenMessage || false);
      }}
    >
      Edit Message
    </button>
  </UserCard>
</ul>

<EditMessageModal code={joined.group.code} bind:this={editMessageModal} />
