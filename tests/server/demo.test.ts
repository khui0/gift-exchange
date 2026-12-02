import { expect, test, vi } from "vitest";
import { createDemoData } from "#lib/demo/data.ts";
import { load } from "../../src/routes/demo/g/[code]/+page.ts";
import { load as loadLayout } from "../../src/routes/demo/+layout.server.ts";

const { demoGroups } = createDemoData();
const parent = async () => loadLayout();

test.each(demoGroups.map(({ group }) => group.code))(
  "demo group %s loads from its direct URL",
  async (code) => {
    const { joined } = await load({ params: { code }, parent });
    expect(joined.group.code).toBe(code);
    expect(joined.members.length).toBeGreaterThan(1);
  },
);

test.each(["unknown", "toString", "__proto__"])(
  "unknown demo code %s returns 404",
  async (code) => {
    await expect(load({ params: { code }, parent })).rejects.toMatchObject({ status: 404 });
  },
);

test("a later visit gets fresh dates without reloading the fixture module", () => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date("2030-06-01T12:00:00Z"));
    const first = loadLayout();
    vi.setSystemTime(new Date("2030-06-11T12:00:00Z"));
    const later = loadLayout();
    for (const group of later.groups) {
      const previous = first.groups.find(({ code }) => code === group.code);
      expect(previous).toBeDefined();
      expect(group.updatedAt.getTime() - previous!.updatedAt.getTime()).toBe(
        10 * 24 * 60 * 60 * 1000,
      );
      const joined = later.demoGroups.find((joined) => joined.group.code === group.code);
      expect(joined?.group.updatedAt).toEqual(group.updatedAt);
    }
  } finally {
    vi.useRealTimers();
  }
});
