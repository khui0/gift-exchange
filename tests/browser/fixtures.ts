import type { JoinedGroup } from "#lib/types.ts";

export function joinedGroup(overrides: Partial<JoinedGroup> = {}): JoinedGroup {
  return {
    group: {
      id: 1,
      ownerId: "owner",
      owner: { id: "owner", name: "Owner" },
      code: "current",
      name: "Gift club",
      description: "Our exchange",
      pattern: 1,
      closed: false,
      createdAt: new Date("2026-01-01"),
      updatedAt: new Date("2026-01-01"),
    },
    self: { id: "owner", name: "Owner", message: "A book please", wishlist: [] },
    members: [
      { id: "owner", name: "Owner" },
      { id: "member", name: "Member" },
    ],
    posts: [],
    restrictions: new Set(),
    isOwner: true,
    match: null,
    archived: false,
    ...overrides,
  };
}
