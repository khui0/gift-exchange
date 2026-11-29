<script lang="ts">
  import type { JoinedGroup } from "#lib/types.ts";
  import dayjs from "dayjs";

  let {
    joined,
  }: {
    joined: JoinedGroup;
  } = $props();
</script>

<ul class="mt-3 flex flex-col gap-2">
  {#each joined.posts as post (post.id)}
    <li class="flex flex-col rounded-box bg-base-200 px-3 py-2">
      <p>
        <span class="font-semibold">{post.name}</span>
        <span class="text-base-content/50"
          >{dayjs(post.updatedAt).isBefore(dayjs().subtract(1, "week"))
            ? dayjs(post.updatedAt).format("M/D/YYYY")
            : dayjs(post.updatedAt).fromNow()}</span
        >
      </p>
      <p>{post.message}</p>
    </li>
  {/each}
</ul>
