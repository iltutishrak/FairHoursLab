const assert = require("node:assert/strict");
const { compare, snapshot } = require("./benchmark.cjs");
const before = snapshot(false),
  after = snapshot();
const { rows, changes } = compare(before, after);
assert.deepEqual(changes, []);
assert.ok(rows.every((r) => r.identical && r.saved >= 0));
assert.ok(rows.some((r) => r.saved > 0));
assert.ok(compare(after, snapshot()).rows.every((r) => r.saved === 0 && r.identical));
const wrong = JSON.parse(JSON.stringify(after));
wrong.results.protected.output.rotation.slots[0].utc += 1800000;
assert.deepEqual(
  compare(before, wrong).changes.map((x) => [x.name, x.policy]),
  [["protected", "rotation"]],
);
const shifted = structuredClone(after);
shifted.results.dst.output.fixed.slots[0].local[0].minute += 60;
assert.ok(compare(before, shifted).rows.some((r) => !r.identical));
const edited = structuredClone(after);
edited.cases.protected.duration = 60;
assert.throws(() => compare(before, edited), /Different cases/);
const other = structuredClone(after);
other.environment.tz = "different";
assert.throws(() => compare(before, other), /Different environment/);
console.log(
  "Verified output equivalence, work counts, changed dates, local clocks and incompatible baselines.",
);
