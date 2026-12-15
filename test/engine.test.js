const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../site/engine.js');

// Use generated placeholders and edge cases instead of a real workbook or personal data.
const names = Array.from({ length: 8 }, (_, i) => `Person ${i + 1}`);
const availabilityRows = [
  ['Dato', 'Ugedag', ...names, 'Antal Ja', 'Antal Nej', 'Antal på vagt'],
  ...Array.from({ length: 31 }, (_, i) => {
    const day = i + 1;
    const available = day === 13 ? [] : day === 20 ? ['Person 6'] : names;
    const date = new Date(Date.UTC(2027, 0, day));
    const weekdays = ['Søndag', 'Mandag', 'Tirsdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lørdag'];
    return [
      `${String(day).padStart(2, '0')}-01-2027`,
      weekdays[date.getUTCDay()],
      ...names.map((name) => available.includes(name) ? 'Ja' : 'Nej'),
      available.length,
      names.length - available.length,
      day === 1 ? 3 : 2,
    ];
  }),
];
const emailRows = [
  ['Navn', 'Email'],
  ...names.map((_, i) => [`Person ${i + 1}`, `person${i + 1}@example.test`]),
];
const parsed = () => E.parseAvailability(availabilityRows, emailRows);

test('parses names, emails, days and the need column', () => {
  const p = parsed();
  assert.equal(p.people.length, 8);
  assert.equal(p.people[0].name, 'Person 1');
  assert.equal(p.people[0].email, 'person1@example.test');
  assert.equal(p.days.length, 31);
  assert.equal(p.hasNeedColumn, true);
  assert.equal(p.days[0].need, 3); // 1 Jan is marked 3 in the example
  assert.equal(p.days[1].need, 2);
  assert.deepEqual(p.warnings, []);
});

test('the number of people is read from the header, so more or fewer students work', () => {
  const rows = [
    ['Dato', 'Ugedag', 'Member A', 'Member B', 'Antal Ja', 'Antal Nej'],
    ['01-02-2027', 'Mandag', 'Ja', 'Ja', 2, 0],
    ['02-02-2027', 'Tirsdag', 'Ja', 'Nej', 1, 1],
  ];
  const p = E.parseAvailability(rows, null);
  assert.deepEqual(p.people.map((x) => x.name), ['Member A', 'Member B']);
  assert.equal(p.hasNeedColumn, false);
  assert.equal(p.days[0].need, 2); // default when there is no column
});

test('accepts ja/Ja/JA, Excel serial dates and Date objects', () => {
  const rows = [
    ['Dato', 'Member A', 'Member B'],
    [46388, 'ja', 'JA'],               // 2027-01-01 as Excel serial
    [new Date(2027, 0, 2), 'Ja', 'Nej'],
    ['3-1-2027', 'Nej', 'Ja'],
  ];
  const p = E.parseAvailability(rows, null);
  assert.deepEqual(p.days.map((d) => d.date), ['2027-01-01', '2027-01-02', '2027-01-03']);
  assert.deepEqual(p.days[0].available, ['Member A', 'Member B']);
});

test('warns about a missing email and an invalid need value', () => {
  const rows = [['Dato', 'Member A', 'Member B', 'Antal på vagt'], ['01-02-2027', 'Ja', 'Ja', 'x']];
  const p = E.parseAvailability(rows, [['Navn', 'Email'], ['Member A', 'member-a@example.test']]);
  assert.equal(p.warnings.length, 2);
});

test('a sheet without a Dato header gives a clear error', () => {
  assert.throws(() => E.parseAvailability([['a', 'b']], null), /Dato/);
});

test('schedule: only available people, right headcount, no duplicates', () => {
  const p = parsed();
  const r = E.schedule(p, { seed: 1 });
  for (const a of r.assignments) {
    assert.equal(new Set(a.people).size, a.people.length, 'duplicate on ' + a.date);
    for (const n of a.people) assert.ok(a.available.includes(n), n + ' not available ' + a.date);
    assert.equal(a.people.length, Math.min(a.need, a.available.length), 'headcount ' + a.date);
  }
});

test('schedule: empty day is flagged, one-person day gets one, three-person day gets three', () => {
  const r = E.schedule(parsed(), { seed: 1 });
  assert.ok(r.issues.some((i) => i.level === 'error' && i.date === '2027-01-13'));
  assert.equal(r.assignments.find((a) => a.date === '2027-01-20').people.length, 1);
  assert.equal(r.assignments.find((a) => a.date === '2027-01-01').people.length, 3);
});

test('schedule: shifts are spread evenly given availability (max - min <= 2)', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const v = Object.values(E.schedule(parsed(), { seed }).counts);
    assert.ok(Math.max(...v) - Math.min(...v) <= 2, 'seed ' + seed + ': ' + v);
  }
});

test('schedule: nobody gets more shifts than days they can work', () => {
  const r = E.schedule(parsed(), { seed: 1 });
  for (const n of Object.keys(r.counts)) assert.ok(r.counts[n] <= r.availDays[n]);
});

test('schedule: same seed gives the same plan', () => {
  const a = E.schedule(parsed(), { seed: 7 }).assignments.map((x) => x.people.join());
  const b = E.schedule(parsed(), { seed: 7 }).assignments.map((x) => x.people.join());
  assert.deepEqual(a, b);
});

test('recompute warns when someone is placed on a day they answered Nej', () => {
  const p = parsed();
  const r = E.schedule(p, { seed: 1 });
  const day = r.assignments.find((a) => a.available.length < 8 && a.people.length);
  const nej = p.people.map((x) => x.name).find((n) => !day.available.includes(n));
  day.people.push(nej);
  const again = E.recompute(p, r.assignments);
  assert.ok(again.issues.some((i) => i.text.includes(nej) && i.text.includes('Nej')));
});

test('toIcs: one event per staffed day, Copenhagen time, stable UIDs, attendees, short lines', () => {
  const p = parsed();
  const r = E.schedule(p, { seed: 1 });
  const ics = E.toIcs(r.assignments, p.people, { start: '14:00', end: '21:00', now: new Date('2026-12-15T10:00:00Z') });
  assert.equal(ics.n, 30); // 31 days, one with nobody
  assert.match(ics.text, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics.text, /DTSTART;TZID=Europe\/Copenhagen:20270105T140000/);
  assert.match(ics.text, /DTEND;TZID=Europe\/Copenhagen:20270105T210000/);
  assert.match(ics.text, /UID:vagt-2027-01-05@vagtplan/);
  assert.match(ics.text, /ATTENDEE;CN=Person [1-8];ROLE=REQ-PARTICIPANT:mailto:person[1-8]@example\.test/);
  assert.ok(!ics.text.includes('20270113T'), 'the empty day must not become an event');
  for (const line of ics.text.split('\r\n')) assert.ok(line.length <= 75, 'line too long: ' + line);
  assert.equal(E.toIcs(r.assignments, p.people, { now: new Date('2026-12-15T10:00:00Z') }).text.split('\n').length, ics.text.split('\n').length);
});

test('toIcs: names with special characters are escaped', () => {
  const name = 'Member, One; Test';
  const plan = [{ date: '2027-02-01', people: [name], need: 1, available: [name] }];
  const ics = E.toIcs(plan, [{ name, email: '' }]);
  assert.ok(ics.text.includes('SUMMARY:Member' + String.fromCharCode(92) + ', One' + String.fromCharCode(92) + '; Test'));
});
