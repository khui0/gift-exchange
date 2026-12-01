<script lang="ts">
  import GroupBanner from "#lib/components/group/group-banner.svelte";
  import ViewWishlistModal from "#lib/components/group/view-wishlist-modal.svelte";
  import Alert from "#lib/components/ui/alert.svelte";
  import Modal from "#lib/components/ui/modal.svelte";
  import { fade } from "svelte/transition";
  import ControlsBar from "./controls-bar.svelte";
  import GroupAlerts from "./group-alerts.svelte";
  import MembersList from "./members-list.svelte";
  import PostsList from "./posts-list.svelte";
  import SelfCard from "./self-card.svelte";

  import type { JoinedGroup } from "#lib/types.ts";

  let { joined }: { joined: JoinedGroup } = $props();

  let resultsModal = <Modal>$state();
  let postsModal = <Modal>$state();
  let viewWishlistModal = <ViewWishlistModal>$state();

  let recipientNameVisible: boolean = $state(false);
</script>

<GroupBanner
  name={joined.group.name}
  description={joined.group.description}
  pattern={joined.group.pattern || 1}
  status={joined.archived ? "Archived" : null}
/>
<ControlsBar {joined} />
<div class="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-[4fr_3fr]">
  <section>
    <h2>Feed</h2>
    <GroupAlerts {joined} {resultsModal} />
    <div class="hidden sm:block">
      <PostsList {joined} />
    </div>
    <div class="sm:hidden">
      <PostsList {joined} count={3} />
      <button class="btn mt-3" onclick={postsModal.show}>View All Posts</button>
    </div>
  </section>
  <section>
    <h2>Members <span class="text-base-content/50">({joined.members.length})</span></h2>
    <SelfCard {joined} />
    <MembersList {joined} />
  </section>
</div>
<Modal
  bind:this={resultsModal}
  title="You'll be gifting to..."
  onshow={() => {
    recipientNameVisible = true;
  }}
  onclose={() => {
    recipientNameVisible = false;
  }}
>
  {#if joined.match !== null}
    {#if recipientNameVisible}
      <p in:fade={{ duration: 500, delay: 500 }} class="my-2 text-4xl font-semibold">
        {joined.match.name}
      </p>
    {/if}
    {#if joined.match.message}
      <p class="text-sm text-base-content/50">Message to you:</p>
      <p>
        {joined.match.message || ""}
      </p>
    {:else}
      <p class="text-sm text-base-content/50">They didn't leave a message</p>
    {/if}
    <button
      class="btn mt-1 self-start"
      onclick={() => {
        if (!joined.match) {
          return;
        }
        viewWishlistModal.show(joined.match.id, joined.match.name);
      }}
    >
      Need inspiration?
    </button>
  {:else}
    <Alert type="error">
      <p>
        An error has occurred. This can happen if your recipient leaves the group after matches have
        been generated. Ask the group owner to generate new matches.
      </p>
    </Alert>
  {/if}
</Modal>

<Modal bind:this={postsModal} title="Posts">
  <PostsList {joined} />
</Modal>

<ViewWishlistModal bind:this={viewWishlistModal} code={joined.group.code} />
