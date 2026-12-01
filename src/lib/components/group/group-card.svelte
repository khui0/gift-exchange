<script lang="ts">
  import GroupBanner from "#lib/components/group/group-banner.svelte";
  import Truncate from "#lib/components/ui/truncate.svelte";
  import type { Group } from "#lib/types.ts";
  import { resolve } from "$app/paths";
  import dayjs from "dayjs";

  let {
    group,
    demo = false,
  }: {
    group: Group;
    demo?: boolean;
  } = $props();
</script>

<a
  class="flex flex-col justify-between rounded-box bg-base-200 p-2"
  href={demo
    ? resolve("/demo/g/[code]", { code: group.code })
    : resolve("/g/[code]", { code: group.code })}
>
  <GroupBanner
    name={group.name}
    description={group.description}
    pattern={group.pattern || 1}
    status={group.archived ? "Archived" : null}
  />
  <div class="mt-2 flex justify-between gap-5">
    <p class="overflow-hidden px-1 text-sm text-ellipsis whitespace-nowrap">
      Created by <span class="font-semibold">
        <Truncate value={group.owner || "Deleted User"} />
      </span>
    </p>
    <p class="px-1 text-sm" title={dayjs(group.updatedAt).format("llll")}>
      Updated {dayjs(group.updatedAt).from(dayjs())}
    </p>
  </div>
</a>
