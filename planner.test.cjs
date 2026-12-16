// No dependencies. All dates are deliberately fixed.
const assert = require("node:assert/strict");
const { plan, at } = require("./planner.js");
const person = (zone, start = 540, end = 1020) => ({ zone, start, end });
const demo = ["America/Los_Angeles", "Europe/London", "Asia/Tokyo"].map((x) => person(x));
const minute = 60000,
  week = 7 * 24 * 60 * minute;
function local(iso, zone, start, end, duration = 30) {
  return at(Date.parse(iso), duration, [person(zone, start, end), person("Europe/Berlin")])
    .local[0];
}
assert.equal(local("2026-03-06T14:00Z", "America/New_York").minute, 540);
assert.equal(local("2026-03-13T14:00Z", "America/New_York").minute, 600);
assert.equal(local("2026-12-01T12:00Z", "Asia/Kathmandu").minute, 1065);
assert.equal(local("2026-12-01T12:00Z", "Asia/Kathmandu").off, 75);
assert.equal(local("2026-12-01T03:00Z", "Pacific/Honolulu").date, "2026-11-30");
assert.equal(local("2026-12-01T14:00Z", "Pacific/Kiritimati").date, "2026-12-02");
assert.equal(local("2026-12-01T16:30Z", "UTC").off, 0);
assert.equal(local("2026-12-01T16:30Z", "UTC", 540, 1020, 60).off, 30);
assert.equal(local("2026-12-01T08:00Z", "UTC").off, 60);
assert.equal(local("2026-12-01T03:00Z", "UTC", 1320, 360).off, 0);
assert.equal(local("2026-12-01T05:45Z", "UTC", 1320, 360).off, 15);
console.log(
  "Passed local clock, daylight saving, quarter-hour, date line, duration and overnight checks.",
);

// Independent reference enumerator for three cities. Try all 48^4 weekly combinations.
// No pruning or assumption about identical weeks. Time-zone conversion is tested above.
function exhaustive({ date, duration, people }) {
  const choices = Array.from({ length: 4 }, (_, w) =>
    Array.from({ length: 48 }, (_, half) => {
      const ts = Date.parse(date) + w * week + half * 30 * minute;
      return at(ts, duration, people).local.map((x) => x.off * x.off);
    }),
  );
  const [a, b, c, d] = choices;
  let worst = Infinity,
    total = Infinity,
    fixedWorst = Infinity,
    fixedTotal = Infinity;
  for (let k = 0; k < 48; k++) {
    const costs = a[k].map((v, i) => v + b[k][i] + c[k][i] + d[k][i]);
    const f = Math.max(...costs),
      t = costs.reduce((x, y) => x + y, 0);
    if (f < fixedWorst || (f === fixedWorst && t < fixedTotal)) {
      fixedWorst = f;
      fixedTotal = t;
    }
  }
  for (const r of a)
    for (const s of b)
      for (const t of c)
        for (let i = 0; i < 48; i++) {
          const x = r[0] + s[0] + t[0] + d[i][0],
            y = r[1] + s[1] + t[1] + d[i][1],
            z = r[2] + s[2] + t[2] + d[i][2];
          const peak = Math.max(x, y, z),
            sum = x + y + z;
          if (peak < worst || (peak === worst && sum < total)) {
            worst = peak;
            total = sum;
          }
        }
  return [fixedWorst, fixedTotal, worst, total];
}
const demos = [
  { date: "2026-12-15", duration: 30, people: demo },
  {
    date: "2026-03-06",
    duration: 60,
    people: [
      person("America/New_York"),
      person("Asia/Kathmandu", 480, 840),
      person("Australia/Sydney", 630, 1020),
    ],
  },
];
for (const sample of demos) {
  const result = plan(sample),
    { fixed, rotation } = result;
  assert.deepEqual(plan(sample), result);
  assert.deepEqual([fixed.worst, fixed.total, rotation.worst, rotation.total], exhaustive(sample));
  assert.equal(new Set(fixed.slots.map((x) => x.utc % 86400000)).size, 1);
  for (const p of [fixed, rotation]) {
    assert.equal(p.slots.length, 4);
    p.slots.forEach((s, i) => {
      assert.equal(Math.floor((s.utc - Date.parse(sample.date)) / 86400000), i * 7);
      assert.equal(s.utc % (30 * minute), 0);
      assert.deepEqual(s.local, at(s.utc, sample.duration, sample.people).local);
    });
    assert.deepEqual(
      p.costs,
      sample.people.map((_, i) => p.slots.reduce((sum, s) => sum + s.local[i].off ** 2, 0)),
    );
  }
  console.log(
    "Verified all 5,308,416 combinations for",
    sample.date,
    "· fixed / rotating peak scores",
    fixed.worst / 3600,
    rotation.worst / 3600,
  );
}
const overlap = plan({
  date: "2026-06-10",
  duration: 60,
  people: [person("Europe/Paris"), person("Europe/London")],
});
assert.equal(overlap.fixed.worst, 0);
assert.equal(overlap.rotation.total, 0);
const safe = plan({ date: "2026-12-23", duration: 30, people: demo, protect: true });
for (const s of [...safe.fixed.slots, ...safe.rotation.slots])
  assert.ok(s.local.every((x) => x.minute >= 360 && x.minute + 30 <= 1320));
assert.throws(
  () =>
    plan({
      date: "2026-06-10",
      duration: 60,
      people: ["America/Los_Angeles", "Asia/Tokyo", "Europe/London"].map((z) => person(z)),
      protect: true,
    }),
  /daytime/,
);
const tutorial = {
  date: "2026-12-23",
  duration: 30,
  protect: true,
  people: [
    person("America/New_York", 480, 1020),
    person("Europe/London", 540, 1140),
    person("Asia/Tokyo", 480, 1080),
  ],
};
const example = plan(tutorial);
assert.deepEqual(
  example.fixed.costs.map((x) => x / 3600),
  [16, 0, 25],
);
assert.deepEqual(
  example.rotation.costs.map((x) => x / 3600),
  [8, 18, 17],
);
assert.equal(example.rotation.slots[2].local[2].date, "2027-01-07");
assert.throws(() => plan({ ...tutorial, date: "2026-02-30" }));
for (let month = 1; month <= 12; month++) {
  const test = plan({ ...tutorial, date: "2026-" + String(month).padStart(2, "0") + "-15" });
  if (test.fixed) assert.ok(test.rotation.worst <= test.fixed.worst);
}
const six = plan({
  ...tutorial,
  protect: false,
  people: [
    ...tutorial.people,
    person("Asia/Dhaka"),
    person("Pacific/Auckland"),
    person("Africa/Nairobi"),
  ],
});
assert.ok(six.rotation.worst <= six.fixed.worst);
assert.equal(six.rotation.slots[3].local.length, 6);
console.log("Passed date validation, 12 monthly example plans, night protection and six cities.");
