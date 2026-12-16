// Replay identical inputs, count work and compare the entire public output of plan().
const { readFileSync, writeFileSync } = require("node:fs");
const { createHash } = require("node:crypto");
const { isDeepStrictEqual: same, parseArgs } = require("node:util");
const { plan } = require("./planner.js");

const city = (zone, start = 540, end = 1020) => ({ zone, start, end });
const tutorial = [
  city("America/New_York", 480, 1020),
  city("Europe/London", 540, 1140),
  city("Asia/Tokyo", 480, 1080),
];
const cases = {
  protected: { date: "2026-12-23", duration: 30, protect: true, people: tutorial },
  pacific: {
    date: "2026-12-15",
    duration: 30,
    protect: false,
    people: [city("America/Los_Angeles"), city("Europe/London"), city("Asia/Tokyo")],
  },
  dst: {
    date: "2026-03-06",
    duration: 60,
    protect: false,
    people: [
      city("America/New_York"),
      city("Asia/Kathmandu", 480, 840),
      city("Australia/Sydney", 630, 1020),
    ],
  },
  six: {
    date: "2026-12-23",
    duration: 30,
    protect: false,
    people: [...tutorial, city("Asia/Dhaka"), city("Pacific/Auckland"), city("Africa/Nairobi")],
  },
  overnight: {
    date: "2026-10-23",
    duration: 60,
    protect: false,
    people: [city("Europe/London", 1320, 360), city("America/New_York"), city("Pacific/Auckland")],
  },
  overlap: {
    date: "2026-06-10",
    duration: 60,
    protect: true,
    people: [city("Europe/Paris"), city("Europe/London")],
  },
};

function snapshot(earlyExit = true) {
  const results = {};
  for (const [name, input] of Object.entries(cases)) {
    const stats = {};
    const output = plan(structuredClone(input), { stats, earlyExit });
    if (!Number.isSafeInteger(stats.cityChecks) || stats.cityChecks < 0)
      throw Error("Missing city check counter.");
    results[name] = { cityChecks: stats.cityChecks, output };
  }
  const { node, icu, tz } = process.versions;
  return {
    format: 1,
    environment: { node, icu, tz: tz ?? "unknown" },
    plannerSHA256: createHash("sha256")
      .update(readFileSync(require.resolve("./planner.js")))
      .digest("hex"),
    earlyExit,
    cases,
    results,
  };
}

function compare(before, after) {
  for (const key of ["format", "environment", "cases"]) {
    if (!same(before[key], after[key]))
      throw Error(
        "Different " + key + ". Restore the original inputs and Node runtime before comparing.",
      );
  }
  const changes = [];
  const rows = Object.keys(after.cases).map((name) => {
    const a = before.results[name],
      b = after.results[name];
    if (!Number.isSafeInteger(a?.cityChecks) || a.cityChecks < 0 || !a.output)
      throw Error("Invalid snapshot for " + name);
    for (const policy of ["fixed", "rotation"]) {
      const left = a.output[policy],
        right = b.output[policy];
      if (!same(left, right)) {
        const summary = (p) =>
          p
            ? {
                utc: p.slots.map((s) => new Date(s.utc).toISOString()),
                cityPoints: p.costs.map((x) => x / 3600),
                peak: p.worst / 3600,
                total: p.total / 3600,
                largestShiftMinutes: Math.max(...p.slots.flatMap((s) => s.local.map((x) => x.off))),
              }
            : null;
        changes.push({ name, policy, before: summary(left), after: summary(right) });
      }
    }
    return {
      case: name,
      before: a.cityChecks,
      after: b.cityChecks,
      saved: a.cityChecks - b.cityChecks,
      identical: same(a.output, b.output),
    };
  });
  return { rows, changes };
}

function main() {
  const { values } = parseArgs({
    options: { save: { type: "string" }, compare: { type: "string" } },
  });
  if (values.save !== undefined && values.compare !== undefined)
    throw Error("Choose either --save or --compare.");
  const after = snapshot();
  if (values.save !== undefined) {
    writeFileSync(values.save, JSON.stringify(after, null, 2) + "\n", { flag: "wx" });
    console.log("Saved", values.save, "· planner SHA-256", after.plannerSHA256);
    return;
  }
  const before =
    values.compare === undefined
      ? snapshot(false)
      : JSON.parse(readFileSync(values.compare, "utf8"));
  const { rows, changes } = compare(before, after);
  console.log(
    values.compare === undefined
      ? "Search with early exit off vs on"
      : "Saved planner vs current planner",
  );
  if (values.compare !== undefined)
    console.log("Planner SHA-256", before.plannerSHA256, "→", after.plannerSHA256);
  console.table(rows);
  if (rows.some((r) => !r.identical)) {
    console.error("Output changed. Inspect UTC starts, local times, scores and the largest shift.");
    console.error(JSON.stringify(changes, null, 2));
    process.exitCode = 1;
  } else {
    const delta = rows.reduce((n, r) => n + r.saved, 0);
    console.log(
      "All schedules and scores match.",
      delta === 0
        ? "No change in city checks."
        : Math.abs(delta).toLocaleString("en-US") +
            (delta < 0 ? " additional" : " fewer") +
            " city checks across " +
            rows.length +
            " cases.",
    );
  }
  if (rows.some((r) => r.saved < 0)) {
    console.error("More work in at least one case. Review the rows with negative savings.");
    process.exitCode = 1;
  }
}
if (require.main === module) main();
module.exports = { compare, snapshot };
