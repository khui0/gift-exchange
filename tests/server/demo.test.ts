import { expect, test } from "vitest";
import { load } from "../../src/routes/demo/g/[code]/+page.ts";

test.each(["winter-friends", "book-club"])("demo group %s loads from its direct URL", (code) => {
  const { joined } = load({ params: { code } });
  expect(joined.group.code).toBe(code);
  expect(joined.members.length).toBeGreaterThan(1);
});

test.each(["unknown", "toString", "__proto__"])("unknown demo code %s returns 404", (code) => {
  expect(() => load({ params: { code } })).toThrow(expect.objectContaining({ status: 404 }));
});
