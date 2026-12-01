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
    expect(later.groups[0].updatedAt.getTime() - first.groups[0].updatedAt.getTime()).toBe(
      10 * 24 * 60 * 60 * 1000,
    );
    expect(later.demoGroups[0].group.updatedAt).toEqual(later.groups[0].updatedAt);
  } finally {
    vi.useRealTimers();
  }
});
