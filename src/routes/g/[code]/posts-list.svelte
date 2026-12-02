<script lang="ts">
  import { getDemo } from "#lib/demo/context.ts";
  import FormStatus from "#lib/components/form/form-status.svelte";
  import EditPostModal from "#lib/components/group/edit-post-modal.svelte";
  import Confirm from "#lib/components/ui/confirm.svelte";
  import ContextMenu from "#lib/components/ui/context-menu.svelte";
  import ExpandableText from "#lib/components/ui/expandable-text.svelte";
  import { FormState, type JoinedGroup } from "#lib/types.ts";
  import { requestGroupAction } from "./group-actions";
  import { refreshAll } from "$app/navigation";
  import dayjs from "dayjs";
  import DotsVerticalIcon from "~icons/tabler/dots-vertical";
  import PinFilledIcon from "~icons/tabler/pin-filled";

  const demo = getDemo();

  let {
    count,
    joined,
  }: {
    count?: number;
    joined: JoinedGroup;
  } = $props();

  let editPostModal = <EditPostModal>$state();
  let deletePostConfirm = <Confirm>$state();

  let deletePostId: number | null = null;

  let formState = $state(FormState.Idle);
  let statusMessage = $state("");

  async function updatePost(method: string, body: { id: number; pinned?: boolean }) {
    if (demo || formState === FormState.Pending) return;
    formState = FormState.Pending;
    statusMessage = "";
    try {
      await requestGroupAction(`/api/group/${joined.group.code}/post`, method, body);
      await refreshAll();
      formState = FormState.Idle;
    } catch (error) {
      formState = FormState.Error;
      statusMessage = error instanceof Error ? error.message : "Unable to update this post.";
    }
  }

  async function pinPost(id: number, pinned: boolean) {
    await updatePost("PATCH", { id, pinned });
  }

  async function deletePost(id: number) {
    await updatePost("DELETE", { id });
  }
</script>

<ul class="mt-3 flex flex-col gap-2">
  {#each count ? joined.posts.slice(0, count) : joined.posts as post (post.id)}
    {@const self = post.userId === joined.self.id}
    <li class="flex flex-col py-2">
      <div class="flex justify-between gap-2">
        <p class="inline-flex flex-wrap items-center gap-x-2">
          {#if post.name}
            <span class="inline-flex items-center gap-1 font-semibold wrap-anywhere">
              {#if post.pinned}
                <PinFilledIcon />
              {/if}{post.name}</span
            >
          {:else}
            <span class="wrap-anywhere text-base-content/50">Deleted user</span>
          {/if}
          <span class="text-base-content/50" title={dayjs(post.createdAt).format("llll")}>
            {dayjs(post.createdAt).isBefore(dayjs().subtract(1, "week"))
              ? dayjs(post.createdAt).format("M/D/YYYY")
              : dayjs(post.createdAt).fromNow()}
          </span>
          {#if post.editedAt}
            <span
              class="text-base-content/50"
              title="Edited on {dayjs(post.editedAt).format('llll')}"
            >
              (edited)
            </span>
          {/if}
        </p>
        {#if self || joined.isOwner}
          <ContextMenu square type="ghost" size="sm" align="end">
            <DotsVerticalIcon />
            {#snippet body()}
              {#if joined.isOwner}
                <button
                  disabled={!!demo}
                  title={demo ? "Unavailable in the demo" : undefined}
                  onclick={() => {
                    pinPost(post.id, !post.pinned);
                  }}
                >
                  {post.pinned ? "Unpin" : "Pin"}
                </button>
              {/if}
              {#if self}
                <button
                  onclick={() => {
                    editPostModal.show(post.id, post.message);
                  }}
                >
                  Edit
                </button>
              {/if}
              <button
                onclick={() => {
                  deletePostId = post.id;
                  deletePostConfirm.prompt();
                }}>Delete</button
              >
            {/snippet}
          </ContextMenu>
        {/if}
      </div>
      <ExpandableText value={post.message} />
    </li>
  {/each}
</ul>
<FormStatus state={formState}>{statusMessage}</FormStatus>

<EditPostModal bind:this={editPostModal} code={joined.group.code} />

<Confirm
  bind:this={deletePostConfirm}
  title="Delete post?"
  body="This cannot be undone"
  action="Delete"
  destructive
  onaccept={() => {
    if (deletePostId === null) return;
    deletePost(deletePostId);
    deletePostId = null;
  }}
/>
