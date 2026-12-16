"use strict";
const $ = (id) => document.getElementById(id);
const svg = (id) => '<svg aria-hidden="true"><use href="#' + id + '"/></svg>';
const pad = (n) => String(n).padStart(2, "0");
const hhmm = (m) => pad(Math.floor(m / 60)) + ":" + pad(m % 60);
const minutes = (s) => (s ? Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5)) : NaN);
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const timeFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "short",
  day: "numeric",
});
const readable = (day) => timeFormat.format(new Date(day + "T00:00:00Z"));
const canonical = (z) => new Intl.DateTimeFormat("en", { timeZone: z }).resolvedOptions().timeZone;
const named = new Map();
function register(name, zone) {
  try {
    named.set(name, canonical(zone));
  } catch {}
}
const accents = new Map(
  Object.entries({
    Calcutta: "Kolkata",
    Katmandu: "Kathmandu",
    Kiev: "Kyiv",
    Rangoon: "Yangon",
    Saigon: "Ho Chi Minh City",
    "Sao Paulo": "São Paulo",
    Bogota: "Bogotá",
    Reykjavik: "Reykjavík",
    Asuncion: "Asunción",
    Zurich: "Zürich",
    Kralendijk: "Kralendijk",
  }),
);
for (const z of Intl.supportedValuesOf("timeZone")) {
  const label = z.split("/").pop().replaceAll("_", " ");
  register(accents.get(label) || label, z);
}
const aliases = {
  UTC: "UTC",
  "San Francisco": "America/Los_Angeles",
  Seattle: "America/Los_Angeles",
  "San Diego": "America/Los_Angeles",
  Portland: "America/Los_Angeles",
  Vancouver: "America/Vancouver",
  Boston: "America/New_York",
  "Washington DC": "America/New_York",
  Miami: "America/New_York",
  Atlanta: "America/New_York",
  Philadelphia: "America/New_York",
  Austin: "America/Chicago",
  Dallas: "America/Chicago",
  Houston: "America/Chicago",
  Montreal: "America/Toronto",
  Ottawa: "America/Toronto",
  "Rio de Janeiro": "America/Sao_Paulo",
  "Buenos Aires": "America/Argentina/Buenos_Aires",
  Manchester: "Europe/London",
  Edinburgh: "Europe/London",
  Barcelona: "Europe/Madrid",
  Munich: "Europe/Berlin",
  Milan: "Europe/Rome",
  "Cape Town": "Africa/Johannesburg",
  Abuja: "Africa/Lagos",
  Mumbai: "Asia/Kolkata",
  Delhi: "Asia/Kolkata",
  "New Delhi": "Asia/Kolkata",
  Bengaluru: "Asia/Kolkata",
  Bangalore: "Asia/Kolkata",
  Chennai: "Asia/Kolkata",
  Hyderabad: "Asia/Kolkata",
  Pune: "Asia/Kolkata",
  Lahore: "Asia/Karachi",
  Islamabad: "Asia/Karachi",
  Chattogram: "Asia/Dhaka",
  Sylhet: "Asia/Dhaka",
  Kathmandu: "Asia/Kathmandu",
  Kolkata: "Asia/Kolkata",
  Beijing: "Asia/Shanghai",
  Shenzhen: "Asia/Shanghai",
  Osaka: "Asia/Tokyo",
  Kyoto: "Asia/Tokyo",
  Hanoi: "Asia/Ho_Chi_Minh",
  "Abu Dhabi": "Asia/Dubai",
  Wellington: "Pacific/Auckland",
};
for (const [name, z] of Object.entries(aliases)) register(name, z);
const popular = [
  "San Francisco",
  "New York",
  "London",
  "Paris",
  "Tokyo",
  "Dhaka",
  "Sydney",
  "Singapore",
  "Nairobi",
  "Kolkata",
  "São Paulo",
  "Dubai",
  "Toronto",
  "Berlin",
  "Los Angeles",
];
const cities = [...new Set([...popular.filter((x) => named.has(x)), ...[...named.keys()].sort()])];
const norm = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[_-]/g, " ")
    .trim();
let state,
  result,
  editing = -1,
  selected,
  toastTimer;
const person = (city, start = 540, end = 1020) => ({ city, zone: named.get(city), start, end });
function nextDate() {
  const d = new Date(Date.now() + 7 * 86400000);
  while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() + 1);
  return iso(d);
}
const initial = () => ({
  date: nextDate(),
  duration: 30,
  mode: "rotation",
  clock24: false,
  protect: true,
  people: [person("New York", 480, 1020), person("London", 540, 1140), person("Tokyo", 480, 1080)],
});
const validDate = (s) =>
  /^20\d\d-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) && iso(Date.parse(s)) === s;
function isWindow(start, end) {
  return (
    [start, end].every((v) => Number.isInteger(v) && v >= 0 && v < 1440) &&
    (end - start + 1440) % 1440 >= 60
  );
}
function unpack() {
  if (!location.hash) return initial();
  try {
    const [ver, date, dur, kind, clock, night, ...entries] = decodeURIComponent(
      location.hash.slice(1),
    ).split("|");
    if (
      ver !== "v1" ||
      !validDate(date) ||
      !["30", "60"].includes(dur) ||
      !["rotation", "fixed"].includes(kind) ||
      !["12", "24"].includes(clock) ||
      !["on", "off"].includes(night) ||
      entries.length < 2 ||
      entries.length > 6
    )
      throw Error();
    const people = entries.map((t) => {
      const [city, x, y] = t.split("~");
      if (!named.has(city) || !isWindow(+x, +y)) throw Error();
      return person(city, +x, +y);
    });
    if (new Set(people.map((p) => p.zone)).size !== people.length) throw Error();
    return {
      date,
      duration: +dur,
      mode: kind,
      clock24: clock === "24",
      protect: night === "on",
      people,
    };
  } catch {
    notice("This link is incomplete. Showing an example instead.");
    return initial();
  }
}
function shareURL() {
  const code = [
    "v1",
    state.date,
    state.duration,
    state.mode,
    state.clock24 ? "24" : "12",
    state.protect ? "on" : "off",
    ...state.people.map((p) => [p.city, p.start, p.end].join("~")),
  ].join("|");
  return location.href.split("#")[0] + "#" + encodeURIComponent(code);
}
function notice(message) {
  clearTimeout(toastTimer);
  $("toast").textContent = message;
  $("toast").hidden = false;
  toastTimer = setTimeout(() => {
    $("toast").hidden = true;
  }, 3700);
}
function time(m) {
  if (state.clock24) return hhmm(m);
  return (Math.floor(m / 60) % 12 || 12) + ":" + pad(m % 60) + " " + (m < 720 ? "AM" : "PM");
}
function icon(p, i) {
  const palette = [
    ["#ffebe0", "#a6432e", "#ff9b66"],
    ["#e9e6ff", "#543caf", "#9d89ff"],
    ["#d8f3f2", "#166966", "#5bbdb2"],
    ["#fbefcc", "#8d5414", "#f9b75d"],
    ["#f9e6f1", "#88215c", "#ed87a5"],
    ["#e9f2fd", "#234793", "#7badee"],
  ];
  const [bg, fg, light] = palette[i];
  const landmarks = {
    "San Francisco":
      '<path d="M2 30h36M9 34V10m3 0v24M28 34V10m3 0v24M2 23q5-3 8-10 10 20 20 0 4 9 8 10M9 14h3m16 0h3M17 23v6m6-6v6"/>',
    London:
      '<path d="M2 34h36M7 33V14h9v19M6 14l5-9 6 9M11 5V2M19 33V22h14v11m-14-8h14m-10 4v3m5-3v3"/><circle cx="11.5" cy="19" r="2"/>',
    Tokyo:
      '<path d="M2 34h36M20 4v6m0 0q-1 16-10 24m10-24q1 16 10 24M14 20h12m-15 7h18m-14 7q5-8 10 0M6 32v-9m28 9V18"/>',
  };
  return (
    '<span class="medal" style="background:' +
    bg +
    '"><svg aria-hidden="true" viewBox="0 0 40 40"><circle fill="' +
    light +
    '" cx="26" cy="14" r="9"/><g stroke="' +
    fg +
    '" stroke-linecap="round" stroke-width="1.8" stroke-linejoin="round" fill="none">' +
    (landmarks[p.city === "New York" ? "San Francisco" : p.city] ||
      '<path d="M3 33h34M6 32V21h7v11m0 0V11h9v21m0-12h6v12m0-6h6v6M17 11V6m0 11v2m0 4v2"/>') +
    "</g></svg></span>"
  );
}
function team() {
  $("people").replaceChildren();
  state.people.forEach((p, i) => {
    const b = document.createElement("button");
    b.className = "city";
    b.ariaLabel = "Edit " + p.city;
    b.innerHTML =
      icon(p, i) +
      '<span class="cityText"><strong>' +
      p.city +
      "</strong><span>" +
      time(p.start) +
      " – " +
      time(p.end) +
      (p.end < p.start ? " (+1)" : "") +
      "</span></span>" +
      svg("edit");
    b.onclick = () => openEditor(i);
    $("people").append(b);
  });
  $("add").disabled = state.people.length >= 6;
  $("add").innerHTML = state.people.length < 6 ? svg("plus") + "Add city" : "6 of 6";
}
function openEditor(index) {
  editing = index;
  const p = state.people[index];
  selected = p?.city || "";
  $("editTitle").textContent = p ? "Edit city" : "Add a city";
  $("remove").hidden = !p || state.people.length <= 2;
  $("apply").textContent = p ? "Save changes" : "Add city";
  $("search").value = selected;
  $("start").value = hhmm(p?.start ?? 540);
  $("end").value = hhmm(p?.end ?? 1020);
  $("places").replaceChildren();
  $("cityError").textContent = "";
  $("choice").textContent = p
    ? p.zone.replaceAll("_", " ")
    : "Search for a city or a nearby place in the same time zone.";
  $("editor").showModal();
  $("search").focus();
  $("search").select();
}
function pick(city) {
  selected = city;
  $("search").value = city;
  $("places").replaceChildren();
  $("choice").textContent = named.get(city).replaceAll("_", " ");
  $("cityError").textContent = "";
}
function matches() {
  const q = norm($("search").value);
  return cities
    .filter((c) => norm(c).startsWith(q))
    .concat(
      cities.filter(
        (c) => !norm(c).startsWith(q) && (norm(c).includes(q) || norm(named.get(c)).includes(q)),
      ),
    )
    .slice(0, 15);
}
function suggestions() {
  selected = "";
  $("choice").textContent = "";
  $("cityError").textContent = "";
  const list = $("places");
  list.replaceChildren();
  for (const c of matches()) {
    const b = document.createElement("button");
    b.type = "button";
    b.innerHTML = c + "<span>" + named.get(c).replaceAll("_", " ") + "</span>";
    b.onclick = () => {
      pick(c);
      $("start").focus();
    };
    list.append(b);
  }
  if (!list.children.length) list.innerHTML = "<p>Try a nearby city in the same time zone.</p>";
}
$("add").onclick = () => openEditor(-1);
$("search").oninput = suggestions;
$("search").onclick = () => {
  if (selected) {
    $("search").select();
  } else suggestions();
};
$("search").onkeydown = (e) => {
  if (e.key === "ArrowDown") {
    e.preventDefault();
    if (!$("places").children.length) suggestions();
    $("places").querySelector("button")?.focus();
  }
  if (e.key === "Enter" && !selected) {
    e.preventDefault();
    const c = matches()[0];
    if (c) pick(c);
  }
};
$("places").onkeydown = (e) => {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    (e.key === "ArrowDown"
      ? e.target.nextElementSibling
      : e.target.previousElementSibling || $("search")
    )?.focus();
  }
};
$("remove").onclick = () => {
  if (editing < 0 || state.people.length <= 2) return;
  state.people.splice(editing, 1);
  $("editor").close();
  update();
};
$("cityForm").onsubmit = (e) => {
  e.preventDefault();
  const c = selected || matches().find((v) => norm(v) === norm($("search").value));
  const start = minutes($("start").value),
    end = minutes($("end").value);
  const fail = (m) => {
    $("cityError").textContent = m;
  };
  if (!c) return fail("Choose a city from the search results.");
  if (!isWindow(start, end))
    return fail("Choose a window of at least one hour and less than a full day.");
  const duplicate = state.people.find((p, i) => i !== editing && p.zone === named.get(c));
  if (duplicate)
    return fail(c + " shares a time zone with " + duplicate.city + ". Use one city per time zone.");
  const p = person(c, start, end);
  if (editing < 0) state.people.push(p);
  else state.people[editing] = p;
  $("editor").close();
  update();
};
function score(value) {
  return (value / 3600).toLocaleString("en-US", { maximumFractionDigits: 2 });
}
function render() {
  const rotation = state.mode === "rotation";
  $("fixed").setAttribute("aria-pressed", String(!rotation));
  $("rotation").setAttribute("aria-pressed", String(rotation));
  $("clock").textContent = state.clock24 ? "Use 12h" : "Use 24h";
  const plan = result[state.mode];
  const cols = state.people.map((p) => '<th scope="col">' + p.city + "</th>").join("");
  const rows = plan.slots
    .map((s) => {
      const day = iso(s.utc);
      const cells = s.local
        .map((x, i) => {
          const other = x.date !== day;
          const label = other ? '<span class="change">' + readable(x.date) + "</span>" : "";
          const status = x.off ? "outside" : "";
          const which = x.minute < 720 ? "sun" : "moon";
          const detail = x.off ? " · " + x.off + " min shift to fit" : " · Within preferred hours";
          return (
            '<td data-city="' +
            state.people[i].city +
            '" title="' +
            x.date +
            " · " +
            time(x.minute) +
            detail +
            '"><span class="time ' +
            status +
            '" aria-label="' +
            x.date +
            " " +
            time(x.minute) +
            detail +
            '">' +
            (x.off ? svg(which) : "") +
            time(x.minute) +
            "</span>" +
            label +
            "</td>"
          );
        })
        .join("");
      return (
        '<tr><th scope="row" title="' +
        new Date(s.utc).toISOString().slice(11, 16) +
        ' UTC">' +
        readable(day) +
        "</th>" +
        cells +
        "</tr>"
      );
    })
    .join("");
  $("times").classList.toggle("many", state.people.length > 3);
  $("times").innerHTML =
    '<table aria-label="Four weekly calls, local start times"><thead><tr><th scope="col">Date <small>UTC</small></th>' +
    cols +
    "</tr></thead><tbody>" +
    rows +
    "</tbody></table>";
  const a = result.fixed,
    b = result.rotation;
  if (!a) {
    $("message").textContent = "Only a rotation fits the night setting on all four dates.";
    $("compare").disabled = true;
    return;
  }
  const gain = a.worst ? (100 * (a.worst - b.worst)) / a.worst : 0;
  let words;
  if (!plan.worst) words = "<strong>Everyone is within hours</strong> for all four meetings.";
  else if (gain > 0)
    words = rotation
      ? "<strong>" +
        (gain < 1 ? "Under 1" : Math.round(gain)) +
        "% lower peak burden</strong> compared with a fixed time."
      : "<strong>Fixed time</strong> keeps one UTC start. Rotating lowers peak burden by " +
        (gain < 1 ? "under 1" : Math.round(gain)) +
        "%.";
  else words = "<strong>Same peak burden</strong> with either plan. Compare each city’s score.";
  $("message").innerHTML = words;
  $("compare").setAttribute("aria-label", $("message").textContent + " Compare the impact.");
  const mkRow = (label, x, y) =>
    '<tr><th scope="row">' +
    label +
    '</th><td class="' +
    (x < y ? "best" : "") +
    '">' +
    score(x) +
    '</td><td class="' +
    (y < x ? "best" : "") +
    '">' +
    score(y) +
    "</td></tr>";
  $("impactTable").innerHTML =
    "<table><thead><tr><th>City</th><th>Fixed</th><th>Rotation</th></tr></thead><tbody>" +
    state.people.map((p, i) => mkRow(p.city, a.costs[i], b.costs[i])).join("") +
    mkRow("Highest", a.worst, b.worst) +
    mkRow("Total", a.total, b.total) +
    "</tbody></table>";
  const higher = state.people.filter((_, i) => b.costs[i] > a.costs[i]).map((p) => p.city);
  $("takeaway").textContent =
    "Peak burden is the highest four-week score for any city. " +
    (higher.length
      ? "Higher scores under rotation for " + higher.join(", ") + "."
      : "No city has a higher score under rotation.") +
    (b.total > a.total ? " Total disruption goes up." : "");
}
function availability(on) {
  for (const id of ["save", "copy", "compare", "fixed", "rotation", "clock"]) $(id).disabled = !on;
}
function update() {
  team();
  $("duration").value = String(state.duration);
  $("date").value = state.date;
  $("protect").checked = state.protect;
  $("dateError").textContent = "";
  try {
    result = FairHours.plan({
      date: state.date,
      duration: state.duration,
      people: state.people,
      protect: state.protect,
    });
    availability(true);
    if (!result.fixed) {
      state.mode = "rotation";
      $("fixed").disabled = true;
    }
    render();
  } catch (err) {
    $("times").replaceChildren();
    $("message").textContent = "No schedule fits these settings.";
    $("dateError").textContent = "Could not calculate a schedule. " + err.message;
    availability(false);
  }
}
function restore() {
  state = unpack();
  update();
}
$("date").min = "2000-01-01";
$("date").max = "2099-12-31";
$("date").onchange = () => {
  if (!validDate($("date").value)) {
    $("dateError").textContent = "Pick a date in 2000–2099.";
    $("times").replaceChildren();
    $("message").textContent = "Choose a valid date to continue.";
    availability(false);
    return;
  }
  state.date = $("date").value;
  update();
};
$("protect").onchange = () => {
  state.protect = $("protect").checked;
  update();
};
$("duration").onchange = () => {
  state.duration = Number($("duration").value);
  update();
};
for (const mode of ["fixed", "rotation"])
  $(mode).onclick = () => {
    state.mode = mode;
    render();
  };
$("clock").onclick = () => {
  state.clock24 = !state.clock24;
  team();
  render();
};
$("about").onclick = () => $("guide").showModal();
$("compare").onclick = () => $("details").showModal();
$("method").onclick = () => {
  $("details").close();
  $("guide").showModal();
};
$("reset").onclick = () => {
  state = initial();
  update();
  if (location.hash) history.replaceState(null, "", location.href.split("#")[0]);
  notice("Example restored.");
};
document
  .querySelectorAll("[data-close]")
  .forEach((b) => (b.onclick = () => b.closest("dialog").close()));
$("copy").onclick = async () => {
  if (location.protocol === "file:")
    return notice("Open the live lab to share a link. You can save the calendar offline.");
  const url = shareURL();
  try {
    await navigator.clipboard.writeText(url);
    notice("Plan link copied. It includes each city and its preferred hours.");
  } catch {
    $("linkField").value = url;
    $("linkDialog").showModal();
    $("linkField").select();
  }
};
$("save").onclick = () => {
  const content = FairCalendar.ics(
    result[state.mode].slots.map((s) => s.utc),
    state.duration,
  );
  const url = URL.createObjectURL(new Blob([content], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "fair-hours-" + state.mode + "-" + state.date + ".ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
};
window.addEventListener("hashchange", restore);
restore();
