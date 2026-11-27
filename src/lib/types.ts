// import type { swapGroup } from "#lib/server/db/schema.js";
import type { PageData } from "../routes/$types";

// export type Group = typeof swapGroup.$inferSelect;
export type Group = NonNullable<PageData["groups"]>[number];
