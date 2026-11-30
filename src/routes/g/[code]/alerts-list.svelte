<script lang="ts">
  import Alert from "#lib/components/ui/alert.svelte";
  import Modal from "#lib/components/ui/modal.svelte";
  import { EMAIL_SENDER } from "#lib/meta.ts";
  import type { JoinedGroup } from "#lib/types.ts";
  import dayjs from "dayjs";

  let {
    joined,
    resultsModal,
  }: {
    joined: JoinedGroup;
    resultsModal: Modal;
  } = $props();
</script>

<div class="mt-3 flex flex-col gap-2">
  {#if joined.group.owner === null}
    <Alert type="warning">
      <p>This group does not have an owner. The previous owner may have deleted their account</p>
    </Alert>
  {:else}
    {#if !joined.group.closed}
      <Alert type="info">
        <p>Matches haven't been picked yet! We'll send you an email when you receive your match</p>
        <p class="mt-1 text-sm text-base-content/50">
          Add <span class="font-semibold">{EMAIL_SENDER}</span> to your known senders so it doesn't get
          marked as spam
        </p>
      </Alert>
    {/if}
    {#if joined.match !== null}
      <Alert type="info">
        <div class="flex flex-wrap items-center gap-x-5 gap-y-2">
          <div>
            <p>Matches have been picked!</p>
            <p class="mt-1 text-sm text-base-content/50">
              Updated {dayjs(joined.match.updatedAt).fromNow()}
            </p>
          </div>
          <button class="btn btn-accent" onclick={resultsModal.show}>View Your Recipient</button>
        </div>
      </Alert>
    {/if}
    {#if !joined.self.message}
      <Alert type="info">
        <p>You haven't set a message for your gifter yet</p>
      </Alert>
    {/if}
  {/if}
</div>
