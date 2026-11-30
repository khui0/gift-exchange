<script lang="ts">
  import EditPostModal from "#lib/components/group/edit-post-modal.svelte";
  import Confirm from "#lib/components/ui/confirm.svelte";
  import ContextMenu from "#lib/components/ui/context-menu.svelte";
  import ExpandableText from "#lib/components/ui/expandable-text.svelte";
  import type { JoinedGroup, Post } from "#lib/types.ts";
  import dayjs from "dayjs";
  import DotsVerticalIcon from "~icons/tabler/dots-vertical";

  let {
    posts,
    joined,
    onupdated,
    ondeleted,
  }: {
    posts: Post[];
    joined: JoinedGroup;
    onupdated: (post: Post) => void;
    ondeleted: (id: number) => void;
  } = $props();

  let editPostModal = <EditPostModal>$state();
  let deletePostConfirm = <Confirm>$state();

  let deletePostId: number | null = null;
  let deleting = $state(false);
  let deleteError = $state("");

  async function deletePost(id: number) {
    if (deleting) return;
    const notify = ondeleted;
    deleting = true;
    deleteError = "";
    try {
      const response = await fetch(`/api/group/${joined.group.code}/post`, {
        method: "DELETE",
        body: JSON.stringify({ id }),
      });
      if (!response.ok) {
        const body = await response.json();
        throw new Error(body.message || "Unable to delete post");
      }
      notify(id);
    } catch (error) {
      deleteError = error instanceof Error ? error.message : "Unable to delete post";
    } finally {
      deleting = false;
    }
  }
</script>

<ul class="mt-3 flex flex-col gap-2">
  {#each posts as post (post.id)}
    {@const self = post.userId === joined.self.id}
    <li class="flex flex-col py-2">
      <div class="flex justify-between gap-2">
        <p class="inline-flex flex-wrap items-center gap-x-2">
          {#if post.name}
            <span class="font-semibold wrap-anywhere">{post.name}</span>
          {:else}
            <span class="wrap-anywhere text-base-content/50">Deleted user</span>
          {/if}
          <span class="text-base-content/50" title={dayjs(post.createdAt).format("llll")}>
            {dayjs(post.createdAt).isBefore(dayjs().subtract(1, "week"))
              ? dayjs(post.createdAt).format("M/D/YYYY")
              : dayjs(post.createdAt).fromNow()}
          </span>
          {#if !dayjs(post.createdAt).isSame(dayjs(post.updatedAt))}
            <span
              class="text-base-content/50"
              title="Edited on {dayjs(post.updatedAt).format('llll')}"
            >
              (edited)
            </span>
          {/if}
        </p>
        {#if self || joined.isOwner}
          <ContextMenu square type="ghost" size="sm" align="end">
            <DotsVerticalIcon />
            {#snippet body()}
              {#if self}
                <button
                  onclick={() => {
                    editPostModal.show(post.id, post.message);
                  }}>Edit</button
                >
              {/if}
              <button
                disabled={deleting}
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

{#if deleteError}
  <p class="mt-3 text-error" role="alert">{deleteError}</p>
{/if}

<EditPostModal bind:this={editPostModal} code={joined.group.code} {onupdated} />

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
