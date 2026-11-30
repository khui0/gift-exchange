import type { swapGroup } from "#lib/server/db/schema.js";
import type { PageData } from "../routes/$types";
import type { PageData as GroupPageData } from "../routes/g/[code]/$types";

export type GroupRecord = typeof swapGroup.$inferSelect;
export type Group = NonNullable<PageData["groups"]>[number];
export type JoinedGroup = NonNullable<GroupPageData["joined"]>;
export type GroupDetails = NonNullable<GroupPageData["joined"]>["group"];
export type Post = JoinedGroup["posts"][number];
export type Wishlist = JoinedGroup["self"]["wishlist"];
export type WishlistItem = JoinedGroup["self"]["wishlist"][number];

export const FormState = {
  Idle: 0,
  Success: 1,
  Error: 2,
  Pending: 3,
};

export type FormState = (typeof FormState)[keyof typeof FormState];
