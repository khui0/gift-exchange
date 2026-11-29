<script lang="ts">
  import { authClient } from "#lib/auth-client.js";
  import EditMessageModal from "#lib/components/group/edit-message-modal.svelte";
  import EditRestrictionsModal from "#lib/components/group/edit-restrictions-modal.svelte";
  import Alert from "#lib/components/ui/alert.svelte";
  import Confirm from "#lib/components/ui/confirm.svelte";
  import GroupBanner from "#lib/components/ui/group-banner.svelte";
  import Modal from "#lib/components/ui/modal.svelte";
  import UserCard from "#lib/components/ui/user-card.svelte";
  import { APP_NAME } from "#lib/meta.js";
  import { FormState } from "#lib/types.ts";
  import type { PageProps } from "./$types";
  import Anonymous from "./anonymous.svelte";
  import ControlsBar from "./controls-bar.svelte";
  import { removeUser } from "./group-actions";

  let formState = $state(FormState.Idle);
  let errorMessage = $state("");

  let { data }: PageProps = $props();

  const session = authClient.useSession();

  let editMessageModal = <EditMessageModal>$state();
  let editRestrictionsModal = <EditRestrictionsModal>$state();
  let matchModal = <Modal>$state();
  let deleteUserConfirm = <Confirm>$state();

  let self = $derived(data.joined?.members.find((m) => m.id === $session.data?.user.id));

  let currentUserIdToRemove: { id: string; name: string } | null = $state(null);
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
    {#if data.joined.isOwner}
      {#if formState === FormState.Error}
        <Alert type="error">
          <p>{errorMessage}</p>
        </Alert>
      {:else if formState === FormState.Success}
        <Alert type="success">
          <p>Generated matches. Emails have been sent to all members.</p>
        </Alert>
      {/if}
    {/if}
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

      <Alert type="info">
        <p>Try changing your message! It can be shown to everyone or just your recipient</p>
      </Alert>
    {:else}
      <Alert type="info">
        <div class="flex flex-wrap items-center justify-between gap-x-5 gap-y-1">
          <p>Matches have been generated!</p>
          <button class="btn btn-accent" onclick={matchModal.show}>View Your Recipient</button>
        </div>
      </Alert>
    {/if}
  </section>
  <h2 class="mt-5">Yourself</h2>
  <ul class="mt-3">
    <UserCard
      name={$session.data?.user.name || ""}
      message={self?.hiddenMessage ? "Message hidden" : self?.message || "No message"}
    >
      <button
        class="btn"
        onclick={() => {
          editMessageModal.show(
            data.joined.self.message || "",
            data.joined.self.hiddenMessage || false,
          );
        }}
      >
        Edit Message
      </button>
    </UserCard>
  </ul>
  <h2 class="mt-5">Group members</h2>
  <ul class="mt-3 flex flex-col gap-2">
    {#each data.joined.members.filter((m) => m.id !== $session.data?.user.id) as member (member.id)}
      <UserCard
        name={member.name}
        message={member.hiddenMessage ? "Message hidden" : member.message || "No message"}
      >
        {#if data.joined.isOwner}
          <button
            class="btn"
            onclick={() => {
              editRestrictionsModal.show(member);
            }}
          >
            Edit Restrictions
          </button>
          <button
            class="btn"
            disabled={data.joined.self.id === member.id}
            onclick={() => {
              currentUserIdToRemove = member;
              deleteUserConfirm.prompt();
            }}
          >
            Kick
          </button>
        {/if}
      </UserCard>
    {/each}
  </ul>

  <EditMessageModal code={data.joined.group.code} bind:this={editMessageModal} />

  {#if data.joined.restrictions}
    <EditRestrictionsModal
      code={data.joined.group.code}
      members={data.joined.members}
      restrictions={data.joined.restrictions}
      bind:this={editRestrictionsModal}
    />
  {/if}

  <Modal bind:this={matchModal} title="Your Recipient">
    {#if data.joined.match !== null}
      <p class="my-2 text-4xl font-semibold">{data.joined.match.name}</p>
      <p>
        <span class="italic">
          {data.joined.match.message ? `"${data.joined.match.message}"` : ""}
        </span>
      </p>
      {#if data.joined.match.hiddenMessage}
        <p class="text-sm text-base-content/50">
          The message above is hidden and can only be seen by you
        </p>
      {/if}
    {:else}
      <p>
        An error has occurred. This can happen if your recipient leaves the group after matches have
        been generated. Ask the group owner to generate new matches.
      </p>
    {/if}
  </Modal>
{/if}

<Confirm
  bind:this={deleteUserConfirm}
  title="Kick {currentUserIdToRemove?.name}?"
  body="They will not be notified"
  action="Remove"
  destructive
  onaccept={() => {
    if (currentUserIdToRemove === null) return;
    removeUser(data.joined?.group.code || "", currentUserIdToRemove.id);
    currentUserIdToRemove = null;
  }}
/>
