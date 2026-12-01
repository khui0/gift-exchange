import { error } from "@sveltejs/kit";
import type { PageLoadEvent } from "./$types";

export async function load({ params, parent }: Pick<PageLoadEvent, "params" | "parent">) {
  const { demoGroups } = await parent();
  const joined = demoGroups.find(({ group }) => group.code === params.code);
  if (!joined) error(404, "Group not found");
  return { joined };
}
