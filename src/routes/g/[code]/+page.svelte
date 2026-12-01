<script lang="ts">
  import GroupBanner from "#lib/components/group/group-banner.svelte";
  import ViewWishlistModal from "#lib/components/group/view-wishlist-modal.svelte";
  import Alert from "#lib/components/ui/alert.svelte";
  import Modal from "#lib/components/ui/modal.svelte";
  import { APP_NAME } from "#lib/meta.js";
  import { fade } from "svelte/transition";
  import type { PageProps } from "./$types";
  import Anonymous from "./anonymous.svelte";
  import ControlsBar from "./controls-bar.svelte";
  import GroupAlerts from "./group-alerts.svelte";
  import MembersList from "./members-list.svelte";
  import PostsList from "./posts-list.svelte";
  import SelfCard from "./self-card.svelte";

  let { data }: PageProps = $props();

  let resultsModal = <Modal>$state();
  let postsModal = <Modal>$state();
  let viewWishlistModal = <ViewWishlistModal>$state();

  let recipientNameVisible: boolean = $state(false);
</script>

<svelte:head>
  <title>
    {data.joined ? `${data.joined.group.name} - ${APP_NAME}` : `Join ${data.name} on ${APP_NAME}`}
  </title>
  <meta
    property="og:title"
    content={data.joined
      ? `${data.joined.group.name} - ${APP_NAME}`
      : `Join ${data.name} on ${APP_NAME}`}
  />
</svelte:head>

{#if !data.joined}
  <Anonymous {...data} />
{:else}
  <GroupBanner
    name={data.joined.group.name}
    description={data.joined.group.description}
    pattern={data.joined.group.pattern || 1}
    status={data.joined.archived ? "Archived" : null}
  />
  <ControlsBar joined={data.joined} />
  <div class="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-[4fr_3fr]">
    <section>
      <h2>Feed</h2>
      <GroupAlerts joined={data.joined} {resultsModal} />
      <div class="hidden sm:block">
        <PostsList joined={data.joined} />
      </div>
      <div class="sm:hidden">
        <PostsList joined={data.joined} count={3} />
        <button class="btn mt-3" onclick={postsModal.show}>View All Posts</button>
      </div>
    </section>
    <section>
      <h2>Members <span class="text-base-content/50">({data.joined.members.length})</span></h2>
      <SelfCard joined={data.joined} />
      <MembersList joined={data.joined} />
    </section>
  </div>
{/if}

{#if data.joined}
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
    {#if data.joined.match !== null}
      {#if recipientNameVisible}
        <p in:fade={{ duration: 500, delay: 500 }} class="my-2 text-4xl font-semibold">
          {data.joined.match.name}
        </p>
      {/if}
      {#if data.joined.match.message}
        <p class="text-sm text-base-content/50">Message to you:</p>
        <p>
          {data.joined.match.message || ""}
        </p>
      {:else}
        <p class="text-sm text-base-content/50">They didn't leave a message</p>
      {/if}
      <button
        class="btn mt-1 self-start"
        onclick={() => {
          if (!data.joined.match) {
            return;
          }
          viewWishlistModal.show(data.joined.match.id, data.joined.match.name);
        }}
      >
        Need inspiration?
      </button>
    {:else}
      <Alert type="error">
        <p>
          An error has occurred. This can happen if your recipient leaves the group after matches
          have been generated. Ask the group owner to generate new matches.
        </p>
      </Alert>
    {/if}
  </Modal>

  <Modal bind:this={postsModal} title="Posts">
    <PostsList joined={data.joined} />
  </Modal>

  <ViewWishlistModal bind:this={viewWishlistModal} code={data.joined.group.code} />
{/if}
