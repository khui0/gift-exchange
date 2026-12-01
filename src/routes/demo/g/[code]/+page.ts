import { error } from "@sveltejs/kit";
import { demoGroups } from "#lib/demo/data.ts";

export function load({ params }: { params: { code: string } }) {
  const joined = demoGroups.find(({ group }) => group.code === params.code);
  if (!joined) error(404, "Group not found");
  return { joined };
}
