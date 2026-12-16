// A reproducible comparison of two policies on the same team and dates.
const { parseArgs } = require("node:util");
const { plan } = require("./planner.js");
const { values } = parseArgs({
  options: {
    date: { type: "string", default: "2026-12-23" },
    duration: { type: "string", default: "30" },
    overnight: { type: "boolean" },
    json: { type: "boolean" },
  },
});
const input = {
  date: values.date,
  duration: Number(values.duration),
  protect: !values.overnight,
  people: [
    { zone: "America/New_York", start: 480, end: 1020 },
    { zone: "Europe/London", start: 540, end: 1140 },
    { zone: "Asia/Tokyo", start: 480, end: 1080 },
  ],
};
const result = plan(input);
if (values.json) console.log(JSON.stringify({ input, result }, null, 2));
else {
  console.log(
    "First UTC date",
    input.date,
    "· length",
    input.duration,
    "min · protect nights",
    input.protect,
  );
  const rows = [];
  for (const [policy, p] of Object.entries(result)) {
    if (!p) {
      console.log("No feasible", policy, "plan.");
      continue;
    }
    console.log(
      policy,
      p.slots.map((x) => new Date(x.utc).toISOString().slice(0, 16) + "Z").join("  "),
    );
    rows.push({
      policy,
      ...Object.fromEntries(input.people.map((person, i) => [person.zone, p.costs[i] / 3600])),
      peak: p.worst / 3600,
      total: p.total / 3600,
      largestShiftMinutes: Math.max(...p.slots.flatMap((x) => x.local.map((y) => y.off))),
    });
  }
  console.table(rows);
  console.log("Each city score sums squared hours of adjustment. Peak is the highest city score.");
}
