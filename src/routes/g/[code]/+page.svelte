<script lang="ts">
  import Alert from "#lib/components/ui/alert.svelte";
  import GroupBanner from "#lib/components/group/group-banner.svelte";
  import Modal from "#lib/components/ui/modal.svelte";
  import { APP_NAME } from "#lib/meta.js";
  import type { PageProps } from "./$types";
  import Anonymous from "./anonymous.svelte";
  import ControlsBar from "./controls-bar.svelte";
  import MembersList from "./members-list.svelte";
  import SelfCard from "./self-card.svelte";
  import PostsList from "./posts-list.svelte";
  import AlertsList from "./alerts-list.svelte";
  import ViewMore from "#lib/components/ui/view-more.svelte";

  let { data }: PageProps = $props();

  let resultsModal = <Modal>$state();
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
  />
  <ControlsBar joined={data.joined} />
  <div class="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-[4fr_3fr]">
    <section>
      <h2>Feed</h2>
      <AlertsList joined={data.joined} {resultsModal} />
      <ViewMore action="Show All Posts">
        <PostsList joined={data.joined} />
      </ViewMore>
    </section>
    <section>
      <h2>You</h2>
      <SelfCard joined={data.joined} />
      <h2 class="mt-5">Group members</h2>
      <MembersList joined={data.joined} />
    </section>
  </div>
{/if}

{#if data.joined}
  <Modal bind:this={resultsModal} title="You'll be gifting to...">
    {#if data.joined.match !== null}
      <p class="my-2 text-4xl font-semibold">{data.joined.match.name}</p>
      <p class="text-sm text-base-content/50">Message to you:</p>
      <p>
        {data.joined.match.message || ""}
      </p>
    {:else}
      <Alert type="error">
        <p>
          An error has occurred. This can happen if your recipient leaves the group after matches
          have been generated. Ask the group owner to generate new matches.
        </p>
      </Alert>
    {/if}
  </Modal>
{/if}
