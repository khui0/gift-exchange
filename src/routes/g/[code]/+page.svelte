<script lang="ts">
  import { authClient } from "#lib/auth-client.js";
  import EditGroupModal from "#lib/components/group/edit-group-modal.svelte";
  import EditMessageModal from "#lib/components/group/edit-message-modal.svelte";
  import EditRestrictionsModal from "#lib/components/group/edit-restrictions-modal.svelte";
  import Confirm from "#lib/components/ui/confirm.svelte";
  import GroupBanner from "#lib/components/ui/group-banner.svelte";
  import Modal from "#lib/components/ui/modal.svelte";
  import UserCard from "#lib/components/ui/user-card.svelte";
  import { APP_NAME } from "#lib/meta.js";
  import { goto, refreshAll } from "$app/navigation";
  import { resolve } from "$app/paths";
  import TablerCircleCheckFilled from "~icons/tabler/circle-check-filled";
  import TablerExclamationCircleFilled from "~icons/tabler/exclamation-circle-filled";
  import type { PageProps } from "./$types";

  const FormState = {
    Idle: 0,
    Success: 1,
    Error: 2,
  };

  type FormState = (typeof FormState)[keyof typeof FormState];

  let formState = $state(FormState.Idle);
  let errorMessage = $state("");

  let { data }: PageProps = $props();

  const session = authClient.useSession();

  let editMessageModal = <EditMessageModal>$state();
  let editGroupModal = <EditGroupModal>$state();
  let editRestrictionsModal = <EditRestrictionsModal>$state();
  let matchModal = <Modal>$state();
  let deleteGroupConfirm = <Confirm>$state();
  let deleteUserConfirm = <Confirm>$state();
  let leaveGroupConfirm = <Confirm>$state();
  let generateMatchesConfirm = <Confirm>$state();
  let resetMatchesConfirm = <Confirm>$state();

  async function deleteGroup() {
    if (!data.joined || !data.joined.isOwner) return;

    const response = await fetch(`/api/group/${data.joined.group.code}`, {
      method: "DELETE",
    });

    if (response.ok) {
      goto(resolve("/"));
    }
  }

  let currentUserIdToRemove: { id: string; name: string } | null = $state(null);

  async function removeUser(userId: string) {
    if (!data.joined) return;

    const response = await fetch(`/api/group/${data.joined.group.code}/user`, {
      method: "DELETE",
      body: JSON.stringify({
        userId,
      }),
    });

    if (response.ok) {
      refreshAll();
    }
  }

  async function leaveGroup() {
    if (!data.joined) return;

    await removeUser(data.joined.self.id);
  }

  async function generateMatches() {
    if (!data.joined || !data.joined.isOwner) return;

    const response = await fetch(`/api/group/${data.joined.group.code}/match`, {
      method: "POST",
    });

    if (response.ok) {
      formState = FormState.Success;

      refreshAll();
    } else {
      formState = FormState.Error;
      errorMessage = (await response.json()).message;
    }
  }

  async function resetMatches() {
    if (!data.joined || !data.joined.isOwner) return;

    const response = await fetch(`/api/group/${data.joined.group.code}/match`, {
      method: "DELETE",
    });

    if (response.ok) {
      refreshAll();
    }
  }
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
  <GroupBanner name={data.name} />
  <div class="mt-5 flex flex-col items-center gap-5 text-center">
    {#if $session.data === null}
      <p>Create a {APP_NAME} account to join this group</p>
      <div class="flex gap-2">
        <a
          class="btn btn-accent"
          href={resolve(`/(auth)/register?${new URLSearchParams({ code: data.code })}`)}
        >
          Get Started
        </a>
        <a
          class="btn btn-ghost"
          href={resolve(`/(auth)/login?${new URLSearchParams({ code: data.code })}`)}
        >
          Sign into existing account
        </a>
      </div>
    {:else if !data.closed}
      <p>This group is open! Join before matches are picked</p>
      <button
        class="btn btn-accent"
        onclick={async () => {
          const response = await fetch(`/api/group/${data.code}/user`, {
            method: "POST",
          });
          if (response.ok) {
            refreshAll();
          }
        }}
      >
        Join Group
      </button>
    {:else}
      <button class="btn" disabled>Group Closed</button>
    {/if}
  </div>
{:else}
  <GroupBanner name={data.joined.group.name} description={data.joined.group.description} />
  <div class="mt-2 flex flex-wrap gap-2">
    {#if data.joined.isOwner}
      {#if !data.joined.group.closed}
        <button class="btn btn-accent" onclick={generateMatchesConfirm.prompt}>
          Generate Matches
        </button>
      {:else}
        <button class="btn" onclick={resetMatchesConfirm.prompt}>Reset Matches</button>
      {/if}
      <button
        class="btn"
        onclick={() => {
          editGroupModal.show(data.joined.group.name, data.joined.group.description);
        }}
      >
        Edit Group Details
      </button>
      <button class="btn" onclick={deleteGroupConfirm.prompt}>Delete Group</button>
    {:else}
      <button class="btn" onclick={leaveGroupConfirm.prompt}>Leave Group</button>
    {/if}
  </div>
  <h2 class="mt-5">Status</h2>
  {#if data.joined.isOwner}
    {#if formState !== FormState.Idle}
      <p class="mt-3 inline-flex items-center gap-2">
        {#if formState === FormState.Error}
          <span class="text-error">
            <TablerExclamationCircleFilled />
          </span>
          {errorMessage}
        {:else if formState === FormState.Success}
          <span class="text-success">
            <TablerCircleCheckFilled />
          </span>
          Generated matches. Emails have been sent to all members.
        {/if}
      </p>
    {/if}
  {/if}
  <section class="mt-3 *:mb-3">
    {#if !data.joined.group.closed}
      <p>
        {#if !data.joined.isOwner}
          Matches haven't been picked yet! We'll send you an email when you receive your match.
        {:else}
          This group is currently joinable. Once you generate matches, this group will become
          closed.
        {/if}
      </p>
      <p>
        Consider changing your message in the meantime. This can be shown to everyone or just your
        recipient.
      </p>
    {:else}
      <p>Matches have been generated!</p>
      <button class="btn btn-accent" onclick={matchModal.show}>View Your Recipient</button>
    {/if}
  </section>
  <h2 class="mt-5">Yourself</h2>
  <ul class="mt-3">
    <UserCard
      name={$session.data?.user.name || ""}
      message={data.joined.members.find((m) => m.id === $session.data?.user.id)?.message ||
        "No message"}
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
        message={member.hiddenMessage ? "(Hidden)" : member.message || "No message"}
      >
        {#if data.joined.isOwner}
          <button
            class="btn max-sm:btn-circle"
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

  <EditGroupModal code={data.joined.group.code} bind:this={editGroupModal} />

  {#if data.joined.restrictions}
    <EditRestrictionsModal
      code={data.joined.group.code}
      members={data.joined.members}
      restrictions={data.joined.restrictions}
      bind:this={editRestrictionsModal}
    />
  {/if}

  <Modal
    bind:this={matchModal}
    title={data.joined.match === null ? "Unable to find your recipient" : ""}
  >
    {#if data.joined.match !== null}
      <div class="flex flex-col items-center gap-2 text-center">
        <h2>Your Recipient</h2>
        <p class="my-2 text-4xl font-bold">{data.joined.match.name}</p>
        <p>
          <span class="italic">
            {data.joined.match.message ? `"${data.joined.match.message}"` : "No message"}
          </span>
        </p>
        {#if data.joined.match.hiddenMessage}
          <p class="text-sm text-base-content/80">
            The message above is hidden and can only be seen by you
          </p>
        {/if}
        <p class="text-sm text-base-content/80">
          Remember to review the group description for details
        </p>
        <p>{data.joined.group.description}</p>
      </div>
    {:else}
      <p class="text-sm text-base-content/80">
        An unforeseen error has been encountered. This may happen if your recipient leaves the group
        after matches have been generated. Ask the group owner to generate new matches.
      </p>
    {/if}
  </Modal>
{/if}

<Confirm
  bind:this={deleteGroupConfirm}
  title="Delete this group?"
  body="This action is irreversible. All members will be removed from the group."
  action="Delete"
  destructive
  onaccept={deleteGroup}
/>

<Confirm
  bind:this={deleteUserConfirm}
  title="Remove {currentUserIdToRemove?.name}?"
  body="Doing so will not notify them."
  action="Remove"
  destructive
  onaccept={() => {
    if (currentUserIdToRemove === null) return;
    removeUser(currentUserIdToRemove.id);
    currentUserIdToRemove = null;
  }}
/>

<Confirm
  bind:this={leaveGroupConfirm}
  title="Leave this group?"
  body="You may not be able to rejoin the group if the owner generates matches."
  action="Leave"
  destructive
  onaccept={leaveGroup}
></Confirm>

<Confirm
  bind:this={generateMatchesConfirm}
  title="Generate matches?"
  body="This will generate random matches and notify all members via email. Make sure your restrictions are properly set before doing so."
  action="Generate"
  onaccept={generateMatches}
></Confirm>

<Confirm
  bind:this={resetMatchesConfirm}
  title="Reset matches?"
  body="This will reopen the group, allowing anyone to join. Members will no longer be able to see their existing recipient."
  action="Reset"
  destructive
  onaccept={resetMatches}
></Confirm>
