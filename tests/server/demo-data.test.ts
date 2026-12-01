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
    updatedAgo: { days: 1 },
    people: { viewer: "Viewer", friend: "Friend" },
    viewer: "viewer",
    groups: [
      {
        code: "sample",
        name: "Sample exchange",
        description: "A gift exchange",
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
  input.updatedAgo = { hours: 3, minutes: 20, seconds: 15 };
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
  input.updatedAgo = {};
  const [joined] = buildDemoData(input).demoGroups;
  expect(joined.group.updatedAt).toEqual(new Date("2030-06-01T12:00:00Z"));
  expect(joined.group.createdAt).toEqual(joined.group.updatedAt);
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
