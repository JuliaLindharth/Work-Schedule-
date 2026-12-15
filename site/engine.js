/* Vagtplan engine: reads the availability sheet rows and builds a fair schedule.
   Works in the browser (window.VagtEngine) and in Node (module.exports). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VagtEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const YES = ['ja', 'yes', 'y', 'j', 'true', '1'];
  const norm = (v) => String(v == null ? '' : v).trim().toLowerCase();

  // ---------- date helpers ----------
  function pad(n) { return String(n).padStart(2, '0'); }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

  // Accept spreadsheet dates as Date objects, Excel serials, or common date strings.
  function parseDate(v) {
    if (v instanceof Date && !isNaN(v)) { const t = new Date(v.getTime() + 12 * 3600 * 1000); return new Date(t.getFullYear(), t.getMonth(), t.getDate()); }
    if (typeof v === 'number' && v > 20000 && v < 80000) { // Excel serial date
      const d = new Date(Math.round((v - 25569) * 86400 * 1000));
      return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    }
    const s = String(v == null ? '' : v).trim();
    let m = s.match(/^(\d{1,2})[-./](\d{1,2})[-./](\d{4})$/);
    if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
    m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    return null;
  }

  const WEEKDAYS = ['Søndag', 'Mandag', 'Tirsdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lørdag'];
  const weekdayName = (d) => WEEKDAYS[d.getDay()];

  // ---------- parsing ----------
  /* rows: array of arrays (the availability tab). emailRows: array of arrays (the email tab). */
  function parseAvailability(rows, emailRows) {
    const warnings = [];
    let headerIdx = rows.findIndex((r) => r && r.some((c) => norm(c) === 'dato'));
    if (headerIdx < 0) throw new Error('Kunne ikke finde en header-række med "Dato". Tjek at arket har kolonnen Dato.');
    const header = rows[headerIdx].map((c) => String(c == null ? '' : c).trim());
    const dateCol = header.findIndex((c) => norm(c) === 'dato');

    let needCol = -1, firstPerson = -1, lastPerson = -1;
    const skip = new Set([dateCol]);
    header.forEach((h, i) => {
      const n = norm(h);
      if (n === 'ugedag') skip.add(i);
      else if (n === 'antal ja' || n === 'antal nej') skip.add(i);
      else if (n.startsWith('antal på vagt') || n.startsWith('antal pa vagt') || n === 'på vagt' || n === 'antal personer') { needCol = i; skip.add(i); }
    });
    const people = [];
    header.forEach((h, i) => {
      if (!skip.has(i) && h !== '') people.push({ name: h, col: i });
    });
    if (!people.length) throw new Error('Fandt ingen navne i headeren.');

    // email lookup
    const emails = {};
    (emailRows || []).forEach((r, i) => {
      if (!r || r.length < 2) return;
      const n = String(r[0] == null ? '' : r[0]).trim();
      const e = String(r[1] == null ? '' : r[1]).trim();
      if (i === 0 && /^(navn|name)$/i.test(n)) return;
      if (n && e) emails[norm(n)] = e;
    });
    people.forEach((p) => {
      p.email = emails[norm(p.name)] || '';
      if (emailRows && !p.email) warnings.push('Mangler email til ' + p.name + ' (fanen med emails).');
    });

    const days = [];
    for (let r = headerIdx + 1; r < rows.length; r++) {
      const row = rows[r];
      if (!row) continue;
      const d = parseDate(row[dateCol]);
      if (!d) continue;
      const avail = people.filter((p) => YES.includes(norm(row[p.col]))).map((p) => p.name);
      let need = 2;
      if (needCol >= 0) {
        const n = parseInt(String(row[needCol]).trim(), 10);
        if (!isNaN(n) && n >= 1 && n <= 10) need = n;
        else if (String(row[needCol] == null ? '' : row[needCol]).trim() !== '') warnings.push('Ugyldigt antal på ' + iso(d) + ', bruger 2.');
      }
      days.push({ date: iso(d), weekday: weekdayName(d), dow: d.getDay(), need, available: avail });
    }
    if (!days.length) throw new Error('Fandt ingen datoer under headeren.');
    return { people, days, warnings, hasNeedColumn: needCol >= 0 };
  }

  // ---------- seeded random ----------
  function rng(seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s += 0x6D2B79F5; let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- scheduling ----------
  /* Result: { assignments: [{date, people:[names], need, available:n}], ... }
     Strategy:
      1. Hardest days first (fewest spare people) so scarce people are not used up on easy days.
      2. For each day pick the available people with the fewest shifts so far, taking the
         share of their availability into account, and avoiding back-to-back days when equal.
      3. Local improvement: swap shifts from over-loaded to under-loaded people until no swap helps.
      4. Never leave a day empty if somebody is available; flag days with nobody. */
  function schedule(parsed, opts) {
    opts = opts || {};
    const rand = rng(opts.seed || 1);
    const names = parsed.people.map((p) => p.name);
    const count = {}; names.forEach((n) => (count[n] = 0));
    const availDays = {}; names.forEach((n) => (availDays[n] = 0));
    parsed.days.forEach((d) => d.available.forEach((n) => availDays[n]++));

    const byDate = {};
    const result = parsed.days.map((d) => {
      const o = { date: d.date, weekday: d.weekday, dow: d.dow, need: d.need, available: d.available.slice(), people: [] };
      byDate[d.date] = o; return o;
    });
    const dayIdx = {}; result.forEach((o, i) => (dayIdx[o.date] = i));

    // days with real choice come last: sort by (available - need) ascending, then by availability count
    const order = result.map((o, i) => i).sort((a, b) => {
      const A = result[a], B = result[b];
      const sa = A.available.length - A.need, sb = B.available.length - B.need;
      if (sa !== sb) return sa - sb;
      return A.available.length - B.available.length || a - b;
    });

    const workedOn = (n, i) => i >= 0 && i < result.length && result[i].people.indexOf(n) >= 0;

    // load = shifts so far relative to how much the person is available (fair share)
    const load = (n) => count[n] / Math.max(availDays[n], 1);

    order.forEach((i) => {
      const o = result[i];
      const cands = o.available.slice();
      const take = Math.min(o.need, cands.length);
      const chosen = [];
      for (let k = 0; k < take; k++) {
        let best = null, bestScore = Infinity;
        cands.forEach((n) => {
          if (chosen.indexOf(n) >= 0) return;
          // Prefer fewer total shifts, then relative availability; avoid consecutive days on ties.
          let score = count[n] * 1000 + load(n) * 100;
          if (workedOn(n, i - 1)) score += 30;
          if (workedOn(n, i + 1)) score += 30;
          if (workedOn(n, i - 2)) score += 8;
          if (workedOn(n, i + 2)) score += 8;
          score += rand() * 5;
          if (score < bestScore) { bestScore = score; best = n; }
        });
        chosen.push(best); count[best]++;
      }
      o.people = chosen;
    });

    // local improvement: move a shift from the person with most shifts to one with fewer
    let improved = true, guard = 0;
    while (improved && guard++ < 2000) {
      improved = false;
      const sorted = names.slice().sort((a, b) => count[b] - count[a]);
      outer:
      for (const hi of sorted) {
        for (const lo of sorted.slice().reverse()) {
          if (count[hi] - count[lo] < 2) continue;
          for (let i = 0; i < result.length; i++) {
            const o = result[i];
            if (o.people.indexOf(hi) >= 0 && o.people.indexOf(lo) < 0 && o.available.indexOf(lo) >= 0) {
              o.people[o.people.indexOf(hi)] = lo;
              count[hi]--; count[lo]++; improved = true; break outer;
            }
          }
        }
      }
    }

    return summarize(parsed, result);
  }

  const dk = (i) => i.slice(8, 10) + '-' + i.slice(5, 7) + '-' + i.slice(0, 4);

  // ---------- analysis ----------
  function summarize(parsed, result) {
    const names = parsed.people.map((p) => p.name);
    const counts = {}; names.forEach((n) => (counts[n] = 0));
    result.forEach((o) => o.people.forEach((n) => counts[n]++));
    const availDays = {}; names.forEach((n) => (availDays[n] = 0));
    parsed.days.forEach((d) => d.available.forEach((n) => availDays[n]++));

    const issues = [];
    result.forEach((o) => {
      o.people.forEach((p) => { if (o.available.indexOf(p) < 0) issues.push({ level: 'warn', date: o.date, text: p + ' er sat på ' + dk(o.date) + ' (' + o.weekday + ') men har svaret Nej.' }); });
      if (o.people.length === 0) issues.push({ level: 'error', date: o.date, text: 'Ingen kan på ' + dk(o.date) + ' (' + o.weekday + '). Vagten er tom og skal løses manuelt.' });
      else if (o.people.length < o.need) issues.push({ level: 'warn', date: o.date, text: dk(o.date) + ' (' + o.weekday + '): ønsket ' + o.need + ', men kun ' + o.people.length + ' kan.' });
    });
    return { assignments: result, counts, availDays, issues };
  }

  /* Recompute counts/issues after a manual edit. */
  function recompute(parsed, assignments) {
    return summarize(parsed, assignments);
  }


  // ---------- calendar export ----------
  const icsEsc = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  function fold(line) {
    // Break long content lines so calendar clients can parse them reliably.
    const out = []; let s = line;
    while (s.length > 73) { out.push(s.slice(0, 73)); s = ' ' + s.slice(73); }
    out.push(s); return out.join('\r\n');
  }
  /* plan: assignments, people: parsed.people. Days with nobody on shift are skipped.
     Event UIDs are fixed per date, so importing the file twice updates instead of duplicating. */
  function toIcs(plan, people, opts) {
    opts = opts || {};
    const st = (opts.start || '14:00').replace(':', '') + '00';
    const en = (opts.end || '21:00').replace(':', '') + '00';
    const stamp = (opts.now || new Date()).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Vagtplan//DA', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-TIMEZONE:Europe/Copenhagen',
      'BEGIN:VTIMEZONE', 'TZID:Europe/Copenhagen',
      'BEGIN:STANDARD', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'END:STANDARD',
      'BEGIN:DAYLIGHT', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'END:DAYLIGHT',
      'END:VTIMEZONE'];
    let n = 0;
    plan.forEach((o) => {
      if (!o.people.length) return; n++;
      const d = o.date.replace(/-/g, '');
      L.push('BEGIN:VEVENT', 'UID:vagt-' + o.date + '@vagtplan', 'DTSTAMP:' + stamp,
        'DTSTART;TZID=Europe/Copenhagen:' + d + 'T' + st, 'DTEND;TZID=Europe/Copenhagen:' + d + 'T' + en,
        'SUMMARY:' + icsEsc(o.people.join(' & ')));
      o.people.forEach((nm) => {
        const p = people.find((x) => x.name === nm);
        if (p && p.email) L.push('ATTENDEE;CN=' + icsEsc(nm) + ';ROLE=REQ-PARTICIPANT:mailto:' + p.email);
      });
      L.push('END:VEVENT');
    });
    L.push('END:VCALENDAR');
    return { text: L.map(fold).join('\r\n') + '\r\n', n };
  }

  return { parseAvailability, schedule, recompute, toIcs, parseDate, iso, weekdayName, WEEKDAYS };
});
