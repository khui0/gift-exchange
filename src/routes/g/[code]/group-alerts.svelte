<script lang="ts">
  import { getDemo } from "#lib/demo/context.ts";
  import Alert from "#lib/components/ui/alert.svelte";
  import Modal from "#lib/components/ui/modal.svelte";
  import { EMAIL_SENDER } from "#lib/meta.ts";
  import type { JoinedGroup } from "#lib/types.ts";
  import dayjs from "dayjs";

  const demo = getDemo();

  let {
    joined,
    resultsModal,
  }: {
    joined: JoinedGroup;
    resultsModal: Modal;
  } = $props();
</script>

<div class="*:mt-2 *:first:mt-3">
  {#if joined.group.owner === null}
    <Alert type="warning">
      <p>This group does not have an owner. The previous owner may have deleted their account</p>
    </Alert>
  {/if}
  {#if !demo && !joined.group.closed && !joined.archived}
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
          <p class="text-sm text-base-content/50">
            Updated {dayjs(joined.match.updatedAt).fromNow()}
          </p>
        </div>
        <button class="btn btn-accent" onclick={resultsModal.show}>View Results</button>
      </div>
    </Alert>
  {/if}
  {#if !demo && !joined.self.message && !joined.archived}
    <Alert type="info">
      <p>You haven't set a message for your gifter yet</p>
    </Alert>
  {/if}
</div>
