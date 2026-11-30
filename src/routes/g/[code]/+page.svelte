<script lang="ts">
  import GroupBanner from "#lib/components/group/group-banner.svelte";
  import ViewWishlistModal from "#lib/components/group/view-wishlist-modal.svelte";
  import Alert from "#lib/components/ui/alert.svelte";
  import Modal from "#lib/components/ui/modal.svelte";
  import { APP_NAME } from "#lib/meta.js";
  import { PostsFeed } from "#lib/posts-feed.svelte.js";
  import { tick, untrack } from "svelte";
  import type { PageProps } from "./$types";
  import AlertsList from "./alerts-list.svelte";
  import Anonymous from "./anonymous.svelte";
  import ControlsBar from "./controls-bar.svelte";
  import MembersList from "./members-list.svelte";
  import PostsList from "./posts-list.svelte";
  import SelfCard from "./self-card.svelte";

  let { data }: PageProps = $props();

  const feedIdentity = $derived(
    data.joined
      ? `${data.joined.group.code}:${data.joined.self.id ?? data.joined.group.ownerId}`
      : null,
  );
  const feed = $derived(
    feedIdentity ? untrack(() => new PostsFeed(data.joined!.group.code, data.joined!)) : null,
  );
  let feedSection: HTMLElement | undefined;

  function attachFeedSection(element: HTMLElement) {
    feedSection = element;
    return () => {
      feedSection = undefined;
    };
  }

  let resultsModal = <Modal>$state();
  let postsModal = <Modal>$state();
  let viewWishlistModal = <ViewWishlistModal>$state();

  async function refreshPosts() {
    const currentFeed = feed;
    if (!currentFeed || !(await currentFeed.refresh()) || currentFeed !== feed) return;
    await tick();
    postsModal.resetScroll();
    if (!postsModal.isOpen()) feedSection?.scrollIntoView({ block: "start" });
  }
</script>

{#snippet pagination()}
  {#if feed?.error}
    <p class="mt-3 text-error" role="alert">{feed.error}</p>
  {/if}
  {#if feed?.nextCursor}
    <button class="btn mt-3" onclick={feed.loadMore} disabled={feed.loading !== null}>
      {feed.loading === "more" ? "Loading..." : "Load more"}
    </button>
  {/if}
{/snippet}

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

{#key feedIdentity}
  {#if !data.joined}
    <Anonymous {...data} />
  {:else if feed}
    <GroupBanner
      name={data.joined.group.name}
      description={data.joined.group.description}
      pattern={data.joined.group.pattern || 1}
      status={data.joined.archived ? "Archived" : null}
    />
    <ControlsBar joined={data.joined} oncreated={feed.prepend} />
    <div class="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-[4fr_3fr]">
      <section {@attach attachFeedSection}>
        <div class="flex items-center justify-between gap-2">
          <h2>Feed</h2>
          <button
            class="btn btn-ghost btn-sm"
            onclick={refreshPosts}
            disabled={feed.loading === "refresh"}
          >
            Refresh
          </button>
        </div>
        <AlertsList joined={data.joined} {resultsModal} />
        <div class="hidden sm:block">
          <PostsList
            joined={data.joined}
            posts={feed.posts}
            onupdated={feed.update}
            ondeleted={feed.remove}
          />
          {@render pagination()}
        </div>
        <div class="sm:hidden">
          <PostsList
            joined={data.joined}
            posts={feed.posts.slice(0, 3)}
            onupdated={feed.update}
            ondeleted={feed.remove}
          />
          {#if feed.posts.length > 3 || feed.nextCursor !== null}
            <button class="btn mt-3" onclick={postsModal.show}>View All Posts</button>
          {/if}
          {#if feed.error}
            <p class="mt-3 text-error" role="alert">{feed.error}</p>
          {/if}
        </div>
      </section>
      <section>
        <h2>Members</h2>
        <SelfCard joined={data.joined} />
        <MembersList joined={data.joined} />
      </section>
    </div>
  {/if}

  {#if data.joined && feed}
    <Modal bind:this={resultsModal} title="You'll be gifting to...">
      {#if data.joined.match !== null}
        <p class="my-2 text-4xl font-semibold">{data.joined.match.name}</p>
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

    <Modal bind:this={postsModal} title="Posts" preserveScroll>
      <button
        class="btn self-end btn-ghost btn-sm"
        onclick={refreshPosts}
        disabled={feed.loading === "refresh"}
      >
        Refresh
      </button>
      <PostsList
        joined={data.joined}
        posts={feed.posts}
        onupdated={feed.update}
        ondeleted={feed.remove}
      />
      {@render pagination()}
    </Modal>

    <ViewWishlistModal bind:this={viewWishlistModal} code={data.joined.group.code} />
  {/if}
{/key}
