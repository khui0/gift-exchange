import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { swap } from "../src/routes/api/group/[code]/match/swap.ts";

test("matching assigns every member exactly one distinct recipient and never themselves", () => {
  const participants = ["owner", "alice", "bob", "carol", "dana", "eli"];
  const restrictions = new Set(["owner->alice", "bob->carol", "dana->eli"]);

  for (let attempt = 0; attempt < 10; attempt++) {
    const matches = swap(participants, restrictions);

    assert.ok(matches);
    assert.deepEqual(Object.keys(matches).sort(), [...participants].sort());
    assert.deepEqual(Object.values(matches).sort(), [...participants].sort());
    for (const [sender, recipient] of Object.entries(matches)) {
      assert.notEqual(sender, recipient);
      assert.ok(!restrictions.has(`${sender}->${recipient}`));
    }
  }
});

test("two members can exchange gifts with each other", () => {
  assert.deepEqual(swap(["owner", "alice"], new Set()), {
    owner: "alice",
    alice: "owner",
  });
});

test("a restriction applies only in its configured direction", () => {
  assert.deepEqual(swap(["owner", "alice", "bob"], new Set(["owner->alice"])), {
    owner: "bob",
    alice: "owner",
    bob: "alice",
  });
});

test("matching rejects a lone member or a member with no eligible recipients", () => {
  assert.equal(swap([], new Set()), null);
  assert.equal(swap(["owner"], new Set()), null);
  assert.equal(swap(["owner", "alice", "bob"], new Set(["owner->alice", "owner->bob"])), null);
});

test("matching agrees with all nine valid four-member draws for every restriction set", () => {
  const members = ["a", "b", "c", "d"];
  const draws = [
    ["b", "a", "d", "c"],
    ["b", "c", "d", "a"],
    ["b", "d", "a", "c"],
    ["c", "a", "d", "b"],
    ["c", "d", "a", "b"],
    ["c", "d", "b", "a"],
    ["d", "a", "b", "c"],
    ["d", "c", "a", "b"],
    ["d", "c", "b", "a"],
  ];
  const edges = members.flatMap((sender) =>
    members
      .filter((recipient) => sender !== recipient)
      .map((recipient) => `${sender}->${recipient}`),
  );
  for (let mask = 0; mask < 1 << edges.length; mask++) {
    const restrictions = new Set(edges.filter((_, index) => mask & (1 << index)));
    const possible = draws.some((draw) =>
      draw.every((recipient, index) => !restrictions.has(`${members[index]}->${recipient}`)),
    );
    const result = swap(members, restrictions);
    assert.equal(result !== null, possible, `Restriction set ${mask}`);
    if (result) {
      assert.equal(new Set(Object.values(result)).size, 4);
      for (const sender of members) {
        assert.ok(members.includes(result[sender]));
        assert.notEqual(sender, result[sender]);
        assert.ok(!restrictions.has(`${sender}->${result[sender]}`));
      }
    }
  }
});

test("matching rejects restrictions that force two senders to share one recipient", () => {
  assert.equal(swap(["owner", "alice", "bob"], new Set(["owner->alice", "alice->owner"])), null);
});

test("an impossible 13-member draw completes without an exhaustive search", () => {
  const result = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
      import assert from 'node:assert/strict';
      import { swap } from ${JSON.stringify(new URL("../src/routes/api/group/[code]/match/swap.ts", import.meta.url).href)};
      Math.random = () => 0.5;
      const members = Array.from({length: 13}, (_, index) => 'member' + index);
      const restrictions = new Set();
      for (const sender of members) {
        for (const recipient of members.slice(11)) restrictions.add(sender + '->' + recipient);
      }
      assert.equal(swap(members, restrictions), null);
    `,
    ],
    { timeout: 3000, encoding: "utf8" },
  );

  assert.equal(result.status, 0, result.error?.message ?? result.stderr);
});
