<script lang="ts">
  import type { Group } from "#lib/types.ts";
  import { resolve } from "$app/paths";
  import dayjs from "dayjs";
  import GroupBanner from "./group-banner.svelte";

  let {
    group,
  }: {
    group: Group;
  } = $props();
</script>

<a
  class={{
    "flex flex-col justify-between rounded-box bg-base-200 p-2": true,
    "opacity-50 transition-opacity hover:opacity-100": group.closed,
  }}
  href={resolve("/g/[code]", { code: group.code })}
>
  <GroupBanner name={group.name} description={group.description} />
  <div class="mt-2 flex justify-between gap-5">
    <p class="overflow-hidden px-2 text-sm text-ellipsis whitespace-nowrap">
      Created by <span class="font-semibold">{group.owner}</span>
    </p>
    <p class="container-badge w-fit shrink-0" title={dayjs(group.updatedAt).toString()}>
      Updated {dayjs(group.updatedAt).from(dayjs())}
    </p>
  </div>
</a>
