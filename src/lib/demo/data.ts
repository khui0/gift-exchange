import type { Group, JoinedGroup, Wishlist } from "#lib/types.ts";

const updatedAt = new Date("2026-12-01T12:00:00Z");
const members = [
  { id: "demo-user-0", name: "Demo" },
  { id: "demo-user-1", name: "Karina" },
  { id: "demo-user-2", name: "Giselle" },
  { id: "demo-user-3", name: "Winter" },
  { id: "demo-user-4", name: "Ningning" },
];

export const wishlists: Record<string, Record<string, Wishlist>> = {
  "01": {
    "demo-user-0": [
      {
        id: 1,
        name: "A new sketchbook",
        url: null,
        notes: "Something with thick paper for watercolors.",
        updatedAt,
      },
    ],
    "demo-user-1": [
      {
        id: 2,
        name: "Coffee beans",
        url: null,
        notes: "I enjoy trying local roasters. Whole beans, please!",
        updatedAt,
      },
    ],
    "demo-user-2": [
      {
        id: 3,
        name: "A good mystery novel",
        url: null,
        notes: "Secondhand books welcome.",
        updatedAt,
      },
    ],
    "demo-user-3": [],
  },
  "02": {
    "demo-user-0": [
      {
        id: 4,
        name: "A reading journal",
        url: null,
        notes: "A place to keep track of this year's favorites.",
        updatedAt,
      },
    ],
    "demo-user-1": [
      {
        id: 5,
        name: "Loose leaf tea",
        url: null,
        notes: "Anything caffeine free for evening reading.",
        updatedAt,
      },
    ],
    "demo-user-2": [],
    "demo-user-3": [
      { id: 6, name: "A bookmark", url: null, notes: "Handmade would be lovely.", updatedAt },
    ],
  },
};

export const demoGroups = [
  {
    group: {
      id: 1,
      ownerId: "demo-user-0",
      owner: members[0],
      code: "01",
      name: "Winter with friends",
      description:
        "Our annual gift exchange. Keep gifts around $25 and bring them to our December dinner.",
      pattern: 1,
      closed: false,
      createdAt: new Date("2026-11-20T12:00:00Z"),
      updatedAt,
    },
    self: {
      ...members[0],
      message: "I love drawing, cozy evenings, and anything handmade.",
      wishlist: wishlists["01"]["demo-user-0"],
    },
    members,
    posts: [
      {
        id: 1,
        userId: "demo-user-0",
        name: "Demo",
        message:
          "Welcome! Add a few ideas to your wishlist before we pick matches. Our budget is $25.",
        pinned: true,
        createdAt: updatedAt,
        updatedAt,
        editedAt: null,
      },
      {
        id: 2,
        userId: "demo-user-1",
        name: "Karina",
        message: "Looking forward to this! I'll bring cookies to dinner.",
        pinned: false,
        createdAt: updatedAt,
        updatedAt,
        editedAt: null,
      },
    ],
    restrictions: new Set(["demo-user-0->demo-user-1"]),
    isOwner: true,
    match: null,
    archived: false,
  },
  {
    group: {
      id: 2,
      ownerId: "demo-user-2",
      owner: members[2],
      code: "02",
      name: "Book club gift swap",
      description:
        "A little something for your reading companion. Bring your wrapped gift to our next meetup.",
      pattern: 3,
      closed: true,
      createdAt: new Date("2026-11-10T12:00:00Z"),
      updatedAt,
    },
    self: {
      ...members[0],
      message: "I'd love something for my reading corner.",
      wishlist: wishlists["02"]["demo-user-0"],
    },
    members,
    posts: [
      {
        id: 3,
        userId: "demo-user-2",
        name: "Giselle",
        message: "Matches are ready! Keep your recipient a secret until our meetup.",
        pinned: true,
        createdAt: updatedAt,
        updatedAt,
        editedAt: null,
      },
      {
        id: 4,
        userId: "demo-user-0",
        name: "Demo",
        message: "My wishlist is up. Can't wait to see everyone!",
        pinned: false,
        createdAt: updatedAt,
        updatedAt,
        editedAt: null,
      },
    ],
    restrictions: null,
    isOwner: false,
    match: { ...members[1], message: "Tea and a good book make my perfect evening.", updatedAt },
    archived: false,
  },
] satisfies JoinedGroup[];

export const groups = demoGroups.map(({ group, archived }) => ({
  ...group,
  owner: group.owner.name,
  archived,
})) satisfies Group[];
