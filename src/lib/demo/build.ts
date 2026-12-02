import type { Group, JoinedGroup, Wishlist } from "#lib/types.ts";

export interface DemoDuration {
  days?: number;
  hours?: number;
  minutes?: number;
  seconds?: number;
}

export interface DemoContent {
  people: Record<string, string>;
  viewer: string;
  groups: {
    code: string;
    name: string;
    description: string;
    pattern?: number;
    createdAgo?: DemoDuration;
    updatedAgo: DemoDuration;
    owner: string;
    recipient?: string;
    members: Record<
      string,
      {
        message?: string;
        wishlist?: { name: string; url?: string; notes?: string }[];
      }
    >;
    posts?: { author: string; message: string; pinned?: boolean; createdAgo?: DemoDuration }[];
    exclusions?: [string, string][];
  }[];
}

export function buildDemoData(content: DemoContent, now = new Date()) {
  const ago = ({ days = 0, hours = 0, minutes = 0, seconds = 0 }: DemoDuration) =>
    new Date(now.getTime() - (((days * 24 + hours) * 60 + minutes) * 60 + seconds) * 1000);
  const people = new Map(
    Object.entries(content.people).map(
      ([key, name], index) => [key, { id: `demo-user-${index}`, name }] as const,
    ),
  );
  const wishlists = new Map<string, Record<string, Wishlist>>();
  let wishlistId = 0;
  let postId = 0;

  const demoGroups = content.groups.map((definition, index): JoinedGroup => {
    if (wishlists.has(definition.code)) {
      throw new Error(`Duplicate demo group code "${definition.code}".`);
    }

    const updatedAt = ago(definition.updatedAgo);
    const membersByKey = new Map(
      Object.entries(definition.members).map(([key, details]) => {
        const person = people.get(key);
        if (!person) throw new Error(`Unknown demo person "${key}" in group "${definition.code}".`);
        return [
          key,
          {
            ...person,
            message: details.message ?? "",
            wishlist: (details.wishlist ?? []).map((item) => ({
              id: ++wishlistId,
              name: item.name,
              url: item.url ?? null,
              notes: item.notes ?? null,
              updatedAt,
            })),
          },
        ] as const;
      }),
    );

    function member(key: string) {
      const person = membersByKey.get(key);
      if (!person) throw new Error(`Unknown demo member "${key}" in group "${definition.code}".`);
      return person;
    }

    const members = [...membersByKey.values()];
    const self = member(content.viewer);
    const owner = member(definition.owner);
    const recipient = definition.recipient === undefined ? null : member(definition.recipient);
    const isOwner = self.id === owner.id;
    const restrictions = new Set(
      (definition.exclusions ?? []).map(
        ([sender, recipient]) => `${member(sender).id}->${member(recipient).id}`,
      ),
    );

    wishlists.set(
      definition.code,
      Object.fromEntries(members.map(({ id, wishlist }) => [id, wishlist])),
    );

    return {
      group: {
        id: index + 1,
        ownerId: owner.id,
        owner: { id: owner.id, name: owner.name },
        code: definition.code,
        name: definition.name,
        description: definition.description,
        pattern: definition.pattern ?? 1,
        closed: recipient !== null,
        createdAt: ago(definition.createdAgo ?? definition.updatedAgo),
        updatedAt,
      },
      self,
      members: members
        .map(({ id, name }) => ({ id, name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      posts: (definition.posts ?? [])
        .map((post) => {
          const createdAt = ago(post.createdAgo ?? definition.updatedAgo);
          return {
            id: ++postId,
            userId: member(post.author).id,
            name: member(post.author).name,
            message: post.message,
            pinned: post.pinned ?? false,
            createdAt,
            updatedAt: createdAt,
            editedAt: null,
          };
        })
        .sort(
          (a, b) =>
            Number(b.pinned) - Number(a.pinned) || b.createdAt.getTime() - a.createdAt.getTime(),
        ),
      restrictions: isOwner ? restrictions : null,
      isOwner,
      match: recipient && {
        id: recipient.id,
        name: recipient.name,
        message: recipient.message,
        updatedAt,
      },
      archived: false,
    };
  });

  const groups = demoGroups
    .map(({ group, archived }) => ({
      ...group,
      owner: group.owner?.name ?? null,
      archived,
    }))
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()) satisfies Group[];

  return {
    demoViewer: people.get(content.viewer),
    demoGroups,
    groups,
    wishlists: Object.fromEntries(wishlists),
  };
}
