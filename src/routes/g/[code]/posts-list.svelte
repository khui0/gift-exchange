<script lang="ts">
  import EditPostModal from "#lib/components/group/edit-post-modal.svelte";
  import ContextMenu from "#lib/components/ui/context-menu.svelte";
  import ExpandableText from "#lib/components/ui/expandable-text.svelte";
  import type { JoinedGroup } from "#lib/types.ts";
  import dayjs from "dayjs";
  import DotsVerticalIcon from "~icons/tabler/dots-vertical";

  let {
    count,
    joined,
  }: {
    count?: number;
    joined: JoinedGroup;
  } = $props();

  let editPostModal = <EditPostModal>$state();
</script>

<ul class="mt-3 flex flex-col gap-2">
  {#each count ? joined.posts.slice(0, count) : joined.posts as post (post.id)}
    {@const self = post.userId === joined.self.id}
    <li class="flex flex-col py-2">
      <div class="flex justify-between gap-2">
        <p class="inline-flex flex-wrap gap-x-3">
          <span class="font-semibold wrap-anywhere">{post.name}</span>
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
              <button>Delete</button>
            {/snippet}
          </ContextMenu>
        {/if}
      </div>
      <ExpandableText value={post.message} />
    </li>
  {/each}
</ul>

<EditPostModal bind:this={editPostModal} code={joined.group.code} />
