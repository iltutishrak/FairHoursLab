const assert = require("node:assert/strict");
const { ics } = require("./calendar.js");
const dates = [
  "2026-03-06T14:00Z",
  "2026-03-13T13:00Z",
  "2026-03-20T13:00Z",
  "2026-03-27T23:30Z",
].map((x) => Date.parse(x));
const feed = ics(dates, 60);
const lines = feed.split("\r\n");
assert.equal(lines.at(-1), "");
assert.equal(lines.at(-2), "END:VCALENDAR");
assert.ok(lines.every((s) => !/[\r\n]/.test(s) && Buffer.byteLength(s) <= 75));
assert.equal(lines.filter((s) => s === "BEGIN:VEVENT").length, 4);
assert.equal(lines.filter((s) => s === "END:VEVENT").length, 4);
assert.equal(new Set(lines.filter((s) => s.startsWith("UID:"))).size, 4);
assert.ok(lines.includes("DTSTART:20260306T140000Z"));
assert.ok(lines.includes("DTSTART:20260313T130000Z"));
assert.ok(lines.includes("DTEND:20260328T003000Z"));
assert.ok(ics(dates, 30).includes("DTEND:20260328T000000Z"));
assert.doesNotMatch(feed, /ATTENDEE|ORGANIZER|VALARM|RRULE/);
assert.throws(() => ics(dates, 15));
assert.throws(() => ics([0, 0, 0, 0], 60));
console.log(
  "Passed UTC calendar, DST week, unique IDs, line length, rollover and invalid input checks.",
);
