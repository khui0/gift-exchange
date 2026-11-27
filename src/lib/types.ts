import type { swapGroup } from "#lib/server/db/schema.js";
import type { PageData } from "../routes/$types";

export type GroupRecord = typeof swapGroup.$inferSelect;
export type Group = NonNullable<PageData["groups"]>[number];
