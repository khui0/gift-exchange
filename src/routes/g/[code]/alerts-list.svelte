<script lang="ts">
  import Alert from "#lib/components/ui/alert.svelte";
  import Modal from "#lib/components/ui/modal.svelte";
  import type { JoinedGroup } from "#lib/types.ts";

  let {
    joined,
    resultsModal,
  }: {
    joined: JoinedGroup;
    resultsModal: Modal;
  } = $props();
</script>

<div class="mt-3 flex flex-col gap-2">
  {#if !joined.group.closed}
    {#if !joined.isOwner}
      <Alert type="info">
        <p>Matches haven't been picked yet! We'll send you an email when you receive your match</p>
      </Alert>
    {:else}
      <Alert type="info">
        <p>Group is currently joinable. Generating matches will close the group</p>
      </Alert>
    {/if}
  {:else}
    <Alert type="info">
      <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p>Matches have been picked!</p>
        <button class="btn btn-accent btn-sm" onclick={resultsModal.show}>
          View Your Recipient
        </button>
      </div>
    </Alert>
  {/if}
  {#if !joined.self.message}
    <Alert type="info">
      <p>Consider leaving a private message for your gifter!</p>
    </Alert>
  {/if}
</div>
