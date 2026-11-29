<script lang="ts">
  import { authClient } from "#lib/auth-client.ts";
  import Alert from "#lib/components/ui/alert.svelte";
  import GroupBanner from "#lib/components/ui/group-banner.svelte";
  import Modal from "#lib/components/ui/modal.svelte";
  import { APP_NAME } from "#lib/meta.js";
  import type { PageProps } from "./$types";
  import Anonymous from "./anonymous.svelte";
  import ControlsBar from "./controls-bar.svelte";
  import MembersList from "./members-list.svelte";
  import SelfCard from "./self-card.svelte";

  let { data }: PageProps = $props();

  const session = authClient.useSession();

  let self = $derived(data.joined?.members.find((m) => m.id === $session.data?.user.id));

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
  <h2 class="mt-5">Details</h2>
  <section class="mt-3 *:mb-3">
    {#if !data.joined.group.closed}
      {#if !data.joined.isOwner}
        <Alert type="info">
          <p>
            Matches haven't been picked yet! We'll send you an email when you receive your match
          </p>
        </Alert>
      {:else}
        <Alert type="info">
          <p>Group is currently joinable. Generating matches will close the group</p>
        </Alert>
      {/if}
    {:else}
      <Alert type="info">
        <div class="flex flex-wrap items-center justify-between gap-x-5 gap-y-1">
          <p>Matches have been picked!</p>
          <button class="btn btn-accent btn-sm" onclick={resultsModal.show}
            >View Your Recipient</button
          >
        </div>
      </Alert>
    {/if}
    {#if !self?.message}
      <Alert type="info">
        <p>Set a message for everyone (or just your gifter) to see!</p>
      </Alert>
    {/if}
  </section>
  <h2 class="mt-5">Yourself</h2>
  <SelfCard joined={data.joined} />
  <h2 class="mt-5">Group members</h2>
  <MembersList joined={data.joined} />
{/if}

{#if data.joined}
  <Modal bind:this={resultsModal} title="You'll be gifting to...">
    {#if data.joined.match !== null}
      <p class="my-2 text-4xl font-semibold">{data.joined.match.name}</p>
      <p class="text-sm text-base-content/50">
        They left this message{data.joined.match.hiddenMessage ? " (only you can see this)" : ""}:
      </p>
      <p>
        <span class="italic">
          {data.joined.match.message ? `"${data.joined.match.message}"` : ""}
        </span>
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
