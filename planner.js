// Four-date minimax scheduling, with all computations on integer UTC minutes.
(function (root) {
  "use strict";
  const DAY = 1440,
    MIN = 60000;
  const formatters = new Map();
  function offset(zone, t) {
    if (!formatters.has(zone)) {
      formatters.set(
        zone,
        new Intl.DateTimeFormat("en-GB", {
          timeZone: zone,
          hourCycle: "h23",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
        }),
      );
    }
    const p = {};
    for (const field of formatters.get(zone).formatToParts(t * MIN))
      if (field.type !== "literal") p[field.type] = Number(field.value);
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) / MIN - t;
  }
  // Split the timeline into constant offset intervals. Locate the transition
  // minute with a binary search. Windows repeated in a fall-back are merged
  // only where the local time is continuously acceptable.
  function segments(day, zone) {
    const start = day - 4 * DAY,
      end = day + 5 * DAY,
      parts = [];
    let from = start,
      d = offset(zone, start);
    for (let t = start + 360; t <= end; t += 360) {
      const next = offset(zone, t);
      if (next === d) continue;
      let l = t - 360,
        r = t;
      while (l + 1 < r) {
        const mid = Math.floor((l + r) / 2);
        if (offset(zone, mid) === d) l = mid;
        else r = mid;
      }
      parts.push([from, r, d]);
      from = r;
      d = next;
    }
    parts.push([from, end, d]);
    return parts;
  }
  function clock(day, p, duration) {
    const { zone, start, end } = p;
    if (
      !zone ||
      ![start, end].every((x) => Number.isInteger(x) && x >= 0 && x < DAY) ||
      (end - start + DAY) % DAY < 60
    )
      throw Error("Check preferred hours.");
    const parts = segments(day, zone),
      windows = [];
    for (const [a, b, d] of parts) {
      for (let local = day - 6 * DAY; local <= day + 6 * DAY; local += DAY) {
        const lo = Math.max(a, local + start - d),
          hi = Math.min(b, local + end + (end < start ? DAY : 0) - d);
        if (lo >= hi) continue;
        const last = windows.at(-1);
        if (last && last[1] === lo) last[1] = hi;
        else windows.push([lo, hi]);
      }
    }
    return (t) => {
      const wall = t + parts.find(([a, b]) => a <= t && b > t)[2];
      let off = Infinity,
        center = Infinity;
      for (const [lo, hi] of windows) {
        if (hi - lo < duration) continue;
        const shift = Math.max(0, lo - t, t + duration - hi);
        const distance = Math.abs(2 * t + duration - lo - hi);
        if (shift < off || (shift === off && distance < center)) {
          off = shift;
          center = distance;
        }
      }
      if (!Number.isFinite(off)) throw Error("No valid window for this date.");
      return {
        local: {
          date: new Date(wall * MIN).toISOString().slice(0, 10),
          minute: ((wall % DAY) + DAY) % DAY,
          off,
        },
        center,
      };
    };
  }
  function at(utc, duration, people) {
    if (!Number.isSafeInteger(utc) || utc % MIN || ![30, 60].includes(duration))
      throw Error("Check date or duration.");
    const t = utc / MIN,
      day = Math.floor(t / DAY) * DAY;
    return { utc, local: people.map((p) => clock(day, p, duration)(t).local) };
  }
  function choices(day, duration, people, protect) {
    const clocks = people.map((p) => clock(day, p, duration));
    return Array.from({ length: 48 }, (_, k) => {
      const t = day + k * 30;
      const values = clocks.map((c) => c(t)),
        local = values.map((x) => x.local);
      // The night rule uses each city’s local clock and the whole meeting.
      if (protect && local.some((x) => x.minute < 360 || x.minute + duration > 1320)) return null;
      const costs = local.map((x) => x.off ** 2);
      return {
        k,
        slot: { utc: t * MIN, local },
        costs,
        peak: Math.max(...costs),
        total: costs.reduce((a, b) => a + b, 0),
        center: values.reduce((n, x) => n + x.center ** 2, 0),
      };
    });
  }
  function less(a, b) {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
    return false;
  }
  // The optional second argument lets the benchmark replay the original search
  // and count work without changing the returned schedule or the browser UI.
  function plan({ date, duration, people, protect = false }, { stats, earlyExit = true } = {}) {
    if (stats) stats.cityChecks = 0;
    const start = Date.parse(date + "T00:00Z");
    if (
      !/^20\d\d-\d\d-\d\d$/.test(date) ||
      !Number.isFinite(start) ||
      new Date(start).toISOString().slice(0, 10) !== date
    )
      throw Error("Pick a valid date in 2000–2099.");
    if (
      !Array.isArray(people) ||
      people.length < 2 ||
      people.length > 6 ||
      ![30, 60].includes(duration)
    )
      throw Error("Use 2–6 cities and a 30 or 60 minute meeting.");
    const weeks = [0, 1, 2, 3].map((i) =>
        choices(start / MIN + i * 7 * DAY, duration, people, protect),
      ),
      n = people.length;
    if (weeks.some((w) => w.every((x) => !x)))
      throw Error("No common daytime slot. Change the cities or turn off night protection.");
    let best = [Infinity],
      winner;
    const save = (items, rank, costs) => {
      best = rank;
      winner = {
        slots: items.map((x) => x.slot),
        costs: Array.from(costs),
        worst: rank[0],
        total: rank[1],
      };
    };
    for (let k = 0; k < 48; k++) {
      const items = weeks.map((w) => w[k]);
      if (items.some((x) => !x)) continue;
      const costs = people.map((_, i) => items.reduce((v, x) => v + x.costs[i], 0));
      const rank = [
        Math.max(...costs),
        costs.reduce((a, b) => a + b, 0),
        Math.max(...items.map((x) => x.peak)),
        0,
        items.reduce((sum, x) => sum + x.center, 0),
        k,
        k,
        k,
        k,
      ];
      if (less(rank, best)) save(items, rank, costs);
    }
    const fixed = winner;
    if (fixed && !fixed.worst) return { fixed, rotation: fixed };
    // A dominated choice can always be replaced in just that week, either
    // reducing the maximum or strictly improving total cost at the same max.
    const frontier = weeks
      .map((w) => w.filter(Boolean))
      .map((w) =>
        w
          .filter(
            (x) => !w.some((y) => y.total < x.total && y.costs.every((v, i) => v <= x.costs[i])),
          )
          .sort((x, y) => x.total - y.total || x.k - y.k),
      );
    const floor = Array.from({ length: 5 }, () => new Float64Array(n));
    const totalFloor = [0, 0, 0, 0, 0];
    for (let j = 3; j >= 0; j--) {
      totalFloor[j] = totalFloor[j + 1] + frontier[j][0].total;
      for (let i = 0; i < n; i++)
        floor[j][i] = floor[j + 1][i] + Math.min(...frontier[j].map((x) => x.costs[i]));
    }
    const partial = Array.from({ length: 5 }, () => new Float64Array(n)),
      path = [];
    // Optimistic lower bounds are computed separately for each city. They
    // need not be jointly achievable to safely prune an entire branch.
    function visit(j, sum, peak, switches, center) {
      const before = partial[j],
        after = partial[j + 1],
        remaining = floor[j + 1];
      for (const x of frontier[j]) {
        const total = sum + x.total,
          lower = total + totalFloor[j + 1];
        if (lower > n * best[0]) break;
        let worst = 0;
        for (let i = 0; i < n; i++) {
          after[i] = before[i] + x.costs[i];
          if (stats) stats.cityChecks++;
          worst = Math.max(worst, after[i] + remaining[i]);
          // The running maximum can only increase. A strict loss already
          // guarantees rejection below. Equal peaks still need tie-breaks.
          if (earlyExit && worst > best[0]) break;
        }
        if (worst > best[0] || (worst === best[0] && lower > best[1])) continue;
        const max = Math.max(peak, x.peak),
          changes = switches + Number(j > 0 && path[j - 1].k !== x.k),
          dist = center + x.center;
        path[j] = x;
        if (j < 3) visit(j + 1, total, max, changes, dist);
        else {
          const rank = [worst, total, max, changes, dist, ...path.map((s) => s.k)];
          if (less(rank, best)) save(path, rank, after);
        }
      }
    }
    visit(0, 0, 0, 0, 0);
    return { fixed, rotation: winner };
  }
  const api = { plan, at };
  if (typeof module !== "undefined") module.exports = api;
  else root.FairHours = api;
})(globalThis);
