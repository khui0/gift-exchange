import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { buildDemoData, type DemoContent } from "#lib/demo/build.ts";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2030-06-01T12:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

function content(): DemoContent {
  return {
    people: { viewer: "Viewer", friend: "Friend" },
    viewer: "viewer",
    groups: [
      {
        code: "sample",
        name: "Sample exchange",
        description: "A gift exchange",
        updatedAgo: { days: 1 },
        owner: "viewer",
        members: {
          viewer: { wishlist: [{ name: "A book" }] },
          friend: { message: "Tea, please", wishlist: [{ name: "Tea", notes: "Herbal" }] },
        },
        posts: [{ author: "friend", message: "Hello!" }],
        exclusions: [["viewer", "friend"]],
      },
    ],
  };
}

test("builds an owner view and links posts, exclusions and wishlists to generated members", () => {
  const result = buildDemoData(content());
  const [joined] = result.demoGroups;
  const friend = joined.members.find(({ name }) => name === "Friend");
  expect(friend).toBeDefined();
  expect(joined.group.ownerId).toBe(joined.self.id);
  expect(joined.isOwner).toBe(true);
  expect(joined.group.closed).toBe(false);
  expect(joined.match).toBeNull();
  expect(joined.posts[0]).toMatchObject({ userId: friend?.id, name: "Friend", message: "Hello!" });
  expect(joined.restrictions).toEqual(new Set([`${joined.self.id}->${friend?.id}`]));
  expect(result.wishlists[joined.group.code][joined.self.id]).toEqual(joined.self.wishlist);
  expect(result.groups[0]).toMatchObject({
    code: joined.group.code,
    owner: joined.self.name,
    closed: false,
  });
});

test("derives a completed participant view and uses the recipient's member message", () => {
  const input = content();
  input.groups[0].owner = "friend";
  input.groups[0].recipient = "friend";
  const result = buildDemoData(input);
  const [joined] = result.demoGroups;
  expect(joined.isOwner).toBe(false);
  expect(joined.group.closed).toBe(true);
  expect(joined.restrictions).toBeNull();
  expect(joined.match).toMatchObject({
    id: joined.group.ownerId,
    name: "Friend",
    message: "Tea, please",
  });
  expect(result.wishlists[joined.group.code][joined.match!.id][0]).toMatchObject({
    name: "Tea",
    notes: "Herbal",
  });
});

test("supplies dates, empty lists and nullable fields without mutating the editable content", () => {
  const input = content();
  input.groups[0].members.friend = {};
  const before = structuredClone(input);
  const result = buildDemoData(input);
  const [joined] = result.demoGroups;
  const friend = joined.members.find(({ name }) => name === "Friend");
  expect(input).toEqual(before);
  expect(joined.group.updatedAt).toEqual(new Date("2030-05-31T12:00:00Z"));
  expect(joined.group.createdAt).toEqual(new Date("2030-05-31T12:00:00Z"));
  expect(joined.group.pattern).toBe(1);
  expect(result.wishlists[joined.group.code][friend!.id]).toEqual([]);
  expect(joined.self.wishlist[0]).toMatchObject({
    url: null,
    notes: null,
    updatedAt: new Date("2030-05-31T12:00:00Z"),
  });
  expect(joined.posts[0]).toMatchObject({ pinned: false, editedAt: null });
});

test("combines day, hour, minute and second offsets from an explicit visit time", () => {
  const input = content();
  input.groups[0].updatedAgo = { hours: 3, minutes: 20, seconds: 15 };
  input.groups[0].createdAgo = { days: 7, hours: 2, minutes: 5, seconds: 10 };
  input.groups[0].recipient = "friend";
  const now = new Date("2040-02-10T12:00:00Z");
  const result = buildDemoData(input, now);
  const [joined] = result.demoGroups;
  const updatedAt = new Date("2040-02-10T08:39:45Z");
  expect(joined.group.createdAt).toEqual(new Date("2040-02-03T09:54:50Z"));
  expect(joined.group.updatedAt).toEqual(updatedAt);
  expect(result.groups[0].updatedAt).toEqual(updatedAt);
  expect(joined.posts[0]).toMatchObject({ createdAt: updatedAt, updatedAt });
  expect(joined.self.wishlist[0].updatedAt).toEqual(updatedAt);
  expect(joined.match?.updatedAt).toEqual(updatedAt);
  expect(now).toEqual(new Date("2040-02-10T12:00:00Z"));
});

test("an empty duration uses the current visit time", () => {
  const input = content();
  input.groups[0].updatedAgo = {};
  const [joined] = buildDemoData(input).demoGroups;
  expect(joined.group.updatedAt).toEqual(new Date("2030-06-01T12:00:00Z"));
  expect(joined.group.createdAt).toEqual(joined.group.updatedAt);
});

test("sorts members by display name without changing the viewer or editable content", () => {
  const input = content();
  input.people = { viewer: "Zoe", friend: "Alice", middle: "Morgan" };
  input.groups[0].members = {
    viewer: input.groups[0].members.viewer,
    middle: {},
    friend: input.groups[0].members.friend,
  };
  const before = structuredClone(input);
  const [joined] = buildDemoData(input).demoGroups;
  expect(joined.members.map(({ name }) => name)).toEqual(["Alice", "Morgan", "Zoe"]);
  expect(joined.self.name).toBe("Zoe");
  expect(joined.self.id).toBe(joined.group.ownerId);
  expect(joined.isOwner).toBe(true);
  expect(input).toEqual(before);
});

test("sorts pinned posts first and orders both pinned and ordinary posts newest first", () => {
  const input = content();
  input.groups[0].posts = [
    { author: "friend", message: "Old ordinary", createdAgo: { days: 4 } },
    { author: "viewer", message: "Old pinned", pinned: true, createdAgo: { days: 7 } },
    { author: "friend", message: "New ordinary", createdAgo: { minutes: 10 } },
    { author: "viewer", message: "New pinned", pinned: true, createdAgo: { days: 2 } },
  ];
  const before = structuredClone(input);
  const [joined] = buildDemoData(input).demoGroups;
  expect(joined.posts.map(({ message }) => message)).toEqual([
    "New pinned",
    "Old pinned",
    "New ordinary",
    "Old ordinary",
  ]);
  expect(input).toEqual(before);
});

test("sorts the group list by latest update regardless of input order or group status", () => {
  const input = content();
  const group = input.groups[0];
  input.groups = [
    { ...structuredClone(group), code: "old-open", updatedAgo: { days: 8 } },
    {
      ...structuredClone(group),
      code: "new-closed",
      recipient: "friend",
      updatedAgo: { hours: 1 },
    },
    { ...structuredClone(group), code: "new-open", updatedAgo: { days: 1 } },
    { ...structuredClone(group), code: "old-closed", recipient: "friend", updatedAgo: { days: 3 } },
  ];
  const before = structuredClone(input);
  const { groups } = buildDemoData(input);
  expect(groups.map(({ code }) => code)).toEqual([
    "new-closed",
    "new-open",
    "old-closed",
    "old-open",
  ]);
  expect(input).toEqual(before);
});

test("each post can override its creation time while omitted offsets use the group default", () => {
  const input = content();
  input.groups[0].posts = [
    {
      author: "friend",
      message: "Older post",
      createdAgo: { days: 3, hours: 2, minutes: 5, seconds: 10 },
    },
    { author: "viewer", message: "Recent post", createdAgo: { minutes: 45 } },
    { author: "friend", message: "Default post" },
    { author: "viewer", message: "Just posted", createdAgo: {} },
  ];
  const [joined] = buildDemoData(input).demoGroups;
  const expectedDates = [
    { message: "Older post", date: "2030-05-29T09:54:50Z" },
    { message: "Recent post", date: "2030-06-01T11:15:00Z" },
    { message: "Default post", date: "2030-05-31T12:00:00Z" },
    { message: "Just posted", date: "2030-06-01T12:00:00Z" },
  ];
  expect(joined.posts).toHaveLength(expectedDates.length);
  for (const { message, date } of expectedDates) {
    expect(joined.posts.find((post) => post.message === message)).toMatchObject({
      createdAt: new Date(date),
      updatedAt: new Date(date),
      editedAt: null,
    });
  }
  expect(joined.group.updatedAt).toEqual(new Date("2030-05-31T12:00:00Z"));
});

test("each group's update offset controls only its own default dates", () => {
  const input = content();
  input.groups[0].recipient = "friend";
  input.groups.push({
    ...structuredClone(input.groups[0]),
    code: "another",
    updatedAgo: { hours: 2 },
  });
  const result = buildDemoData(input);
  const expectedDates = [new Date("2030-05-31T12:00:00Z"), new Date("2030-06-01T10:00:00Z")];
  for (const [index, updatedAt] of expectedDates.entries()) {
    const joined = result.demoGroups[index];
    expect(joined.group).toMatchObject({ createdAt: updatedAt, updatedAt });
    expect(result.groups.find(({ code }) => code === joined.group.code)?.updatedAt).toEqual(
      updatedAt,
    );
    expect(joined.posts[0]).toMatchObject({ createdAt: updatedAt, updatedAt });
    expect(joined.match?.updatedAt).toEqual(updatedAt);
    for (const wishlist of Object.values(result.wishlists[joined.group.code])) {
      for (const item of wishlist) expect(item.updatedAt).toEqual(updatedAt);
    }
  }
});

test("keeps person identity across groups and generates distinct post and wishlist IDs", () => {
  const input = content();
  input.groups.push({ ...structuredClone(input.groups[0]), code: "another" });
  const first = buildDemoData(input);
  expect(buildDemoData(input)).toEqual(first);
  expect(first.demoGroups[0].members).toEqual(first.demoGroups[1].members);
  expect(new Set(first.demoGroups.map(({ group }) => group.id)).size).toBe(input.groups.length);
  const posts = first.demoGroups.flatMap(({ posts }) => posts);
  expect(new Set(posts.map(({ id }) => id)).size).toBe(posts.length);
  const items = Object.values(first.wishlists).flatMap((members) => Object.values(members).flat());
  expect(new Set(items.map(({ id }) => id)).size).toBe(items.length);
});

test("reports duplicate group codes instead of overwriting wishlists", () => {
  const input = content();
  input.groups.push(structuredClone(input.groups[0]));
  expect(() => buildDemoData(input)).toThrow('Duplicate demo group code "sample"');
});

test("reports a group member missing from the people list", () => {
  const input = content();
  input.groups[0].members.missing = {};
  expect(() => buildDemoData(input)).toThrow('Unknown demo person "missing"');
});

const invalidReferences: { name: string; edit: (input: DemoContent) => void }[] = [
  {
    name: "viewer",
    edit: (input) => {
      input.viewer = "missing";
    },
  },
  {
    name: "owner",
    edit: (input) => {
      input.groups[0].owner = "missing";
    },
  },
  {
    name: "recipient",
    edit: (input) => {
      input.groups[0].recipient = "missing";
    },
  },
  {
    name: "post author",
    edit: (input) => {
      input.groups[0].posts = [{ author: "missing", message: "Hello" }];
    },
  },
  {
    name: "exclusion",
    edit: (input) => {
      input.groups[0].exclusions = [["viewer", "missing"]];
    },
  },
];

test.each(invalidReferences)("reports an unknown $name", ({ edit }) => {
  const input = content();
  edit(input);
  expect(() => buildDemoData(input)).toThrow('Unknown demo member "missing"');
});
