(function (root) {
  "use strict";
  function stamp(t) {
    if (!Number.isSafeInteger(t) || t % 60000 !== 0) throw Error("Expected a UTC minute.");
    return new Date(t).toISOString().slice(0, 19).replaceAll("-", "").replaceAll(":", "") + "Z";
  }
  function ics(starts, duration) {
    if (
      !Array.isArray(starts) ||
      starts.length !== 4 ||
      new Set(starts).size !== 4 ||
      ![30, 60].includes(duration)
    )
      throw Error("Expected four different starts and a duration of 30 or 60 minutes.");
    const created = stamp(Math.floor(Date.now() / 60000) * 60000);
    const out = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Fair Hours Lab//Team meetings//EN",
      "CALSCALE:GREGORIAN",
    ];
    for (const utc of starts) {
      const start = stamp(utc);
      out.push(
        "BEGIN:VEVENT",
        "UID:" + start + "-" + duration + "@fair-hours-lab.comelystarfish32.chatgpt.site",
        "DTSTAMP:" + created,
        "DTSTART:" + start,
        "DTEND:" + stamp(utc + duration * 60000),
        "SUMMARY:Team meeting",
        "END:VEVENT",
      );
    }
    return [...out, "END:VCALENDAR", ""].join("\r\n");
  }
  const api = { ics };
  if (typeof module !== "undefined") module.exports = api;
  else root.FairCalendar = api;
})(globalThis);
