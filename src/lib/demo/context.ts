import { createContext } from "svelte";
import type { Wishlist } from "#lib/types.ts";

export interface DemoContext {
  wishlists: Record<string, Record<string, Wishlist>>;
}

const [get, set, has] = createContext<DemoContext>();

export const setDemo = set;
export function getDemo() {
  return has() ? get() : undefined;
}
