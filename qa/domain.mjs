import test from "node:test";
import assert from "node:assert/strict";
import {
  cost,
  create,
  day,
  delta,
  importTrip,
  localDate,
  move,
  overlap,
  time,
  total,
  valid,
} from "../src/domain.ts";
function sample() {
  const t = create("paris");
  t.days.push(day());
  t.days[0].transport = 50;
  t.days[0].stops.push({ place: 0, start: 540, duration: 90, price: 40 });
  return t;
}
test("party, shared costs and moving days", () => {
  const t = sample();
  assert.equal(total(t), 690);
  t.party = 2;
  assert.equal(total(t), 730);
  move(t, 0, 0, 1);
  assert.equal(cost(t, 0), 350);
  assert.equal(cost(t, 1), 380);
  assert.equal(total(t), 730);
  t.days = [day()];
  t.limit = 0;
  assert.equal(total(t), 0);
  assert.ok(valid(t));
});
test("file validation, independent copy, local dates", () => {
  const t = sample();
  t.date = "2028-02-29";
  const copy = importTrip(JSON.stringify({ version: 1, trip: t }));
  assert.notEqual(copy.id, t.id);
  assert.equal(copy.date, t.date);
  assert.equal(total(copy), 690);
  assert.equal(localDate(1, new Date(t.date + "T12:00")), "2028-03-01");
  for (const bad of [
    { party: 0 },
    { days: [] },
    { date: "2027-02-29" },
    { currency: "?" },
    { days: [null] },
    { room: -1 },
  ])
    assert.throws(() =>
      importTrip(JSON.stringify({ version: 1, trip: { ...t, ...bad } })),
    );
});
test("time boundaries and date line", () => {
  const d = sample().days[0],
    s = d.stops[0];
  d.stops.push({ ...s, start: 630 });
  assert.equal(overlap(d, s), false);
  s.duration++;
  assert.ok(overlap(d, s));
  assert.equal(time(1455), "00:15");
  assert.equal(delta(-179, 179), -2);
  assert.equal(delta(179, -179), 2);
});
test("changing order preserves shared and individual totals", () => {
  const t = sample();
  t.party = 3;
  t.days[0].extra = 70;
  t.days[0].stops.push({ place: 1, start: 700, duration: 60, price: 10 });
  const before = total(t);
  t.days[0].stops.reverse();
  assert.equal(total(t), before);
  assert.equal(before, 870);
});
test("bad indices and times never reach a restored trip", () => {
  for (const change of [
    { place: 4 },
    { start: 1440 },
    { duration: 0 },
    { price: -1 },
  ]) {
    const t = sample();
    Object.assign(t.days[0].stops[0], change);
    assert.equal(valid(t), false);
  }
});
import {
  suggest,
  project,
  km,
  breakdown,
  conflicts,
  lengthOf,
} from "../src/route.ts";
const route = () =>
  [0, 1, 2, 3].map((place, i) => ({
    place,
    start: 540 + i * 90,
    duration: 60,
    price: 10,
  }));
test("empty and coincident stops have zero distance and finite coordinates", () => {
  const p = { lat: 0, lon: 179 };
  assert.deepEqual(project([]), []);
  assert.deepEqual(project([p, p]), [
    { x: 168, y: 106 },
    { x: 168, y: 106 },
  ]);
  assert.equal(lengthOf("paris", []), 0);
  assert.equal(suggest("paris", []).changed, false);
  const [a] = route();
  assert.equal(suggest("paris", [a, a]).after, 0);
  assert.ok(km(p, { lat: 0, lon: -179 }) < 223);
});
test("shorter order preserves origin, price, fixed slots and original input", () => {
  const d = route();
  const copy = structuredClone(d);
  const result = suggest("paris", d);
  assert.deepEqual(d, copy);
  assert.ok(result.after < result.before);
  assert.deepEqual(
    result.stops.map((o) => o.place),
    [0, 3, 1, 2],
  );
  d[2].fixed = true;
  const fixed = suggest("paris", d);
  assert.deepEqual(fixed.stops[2], d[2]);
  d[2].start = 550;
  const blocked = suggest("paris", d);
  assert.equal(blocked.changed, false);
  assert.equal(blocked.blocked, true);
});
test("import keeps locks, move refuses locked stops, overnight conflicts and budget categories", () => {
  const t = sample();
  t.days[0].stops[0].fixed = true;
  t.days[0].extra = 10;
  const copy = importTrip(JSON.stringify({ version: 1, trip: t }));
  assert.equal(copy.days[0].stops[0].fixed, true);
  move(copy, 0, 0, 1);
  assert.equal(copy.days[0].stops.length, 1);
  assert.deepEqual(breakdown(copy), [600, 40, 50, 10]);
  copy.days[0].stops[0].start = 1430;
  copy.days[1].stops.push({ ...route()[0], start: 10 });
  assert.ok(conflicts(copy, 0, 0) && conflicts(copy, 1, 0));
  copy.days[0].stops[0].fixed = "yes";
  assert.equal(valid(copy), false);
});
import {
  groups,
  appendCity,
  shiftCity,
  connectionIssue,
  fitArrival,
  town,
} from "../src/domain.ts";
const transfer = { start: 540, duration: 180, price: 75 };
test("legacy JSON, city blocks, shared transfer and roundtrip", () => {
  const x = importTrip(JSON.stringify({ version: 1, trip: sample() }));
  assert.equal(groups(x).length, 1);
  assert.ok(appendCity(x, "rome", 2, transfer));
  assert.ok(appendCity(x, "dubai", 1, { ...transfer, price: 55 }));
  assert.equal(total(x), 1720);
  assert.deepEqual(breakdown(x), [1500, 40, 180, 0]);
  move(x, 0, 0, 3);
  assert.equal(x.days[0].stops.length, 1);
  shiftCity(x, 0, 2);
  assert.equal(x.slug, "rome");
  assert.equal(town(x, 3), "paris");
  assert.equal(x.days[3].stops[0].price, 40);
  assert.equal(total(x), 1720);
  assert.ok(valid(x));
  const restored = importTrip(JSON.stringify({ version: 2, trip: x }));
  assert.equal(total(restored), 1720);
  assert.deepEqual(groups(restored), groups(x));
  assert.deepEqual(restored.days[2].transfer, transfer);
});
test("reject duplicate city, overflow, unknown legs and broken transfer fields", () => {
  const x = sample();
  assert.equal(appendCity(x, "paris", 2, transfer), false);
  assert.equal(appendCity(x, "dubai", 28, transfer), false);
  assert.equal(appendCity(x, "dubai", 1, { ...transfer, price: -1 }), false);
  assert.equal(appendCity(x, "dubai", 1, transfer), true);
  for (const bad of [
    { city: "unknown" },
    { transfer: null },
    { transfer: { ...transfer, start: 1440 } },
    { transfer: { ...transfer, duration: 0 } },
    { city: "paris" },
  ]) {
    const broken = structuredClone(x);
    Object.assign(broken.days[3], bad);
    assert.throws(() =>
      importTrip(JSON.stringify({ version: 2, trip: broken })),
    );
  }
});
test("arrival adjustment respects fixed appointments and midnight", () => {
  const x = sample();
  x.clock = "legacy";
  appendCity(x, "dubai", 2, transfer);
  const d = x.days[3];
  d.stops = route().slice(0, 2);
  assert.ok(connectionIssue(x, 3));
  d.stops[1].fixed = true;
  assert.equal(fitArrival(d), null);
  d.stops[1].fixed = false;
  d.stops = fitArrival(d);
  assert.equal(d.stops[0].start, 720);
  assert.equal(connectionIssue(x, 3), false);
  d.transfer = { ...transfer, start: 1380 };
  assert.ok(connectionIssue(x, 3));
  assert.equal(fitArrival(d), null);
});
import {
  resolveLocal,
  endpoint,
  calendar,
  zones,
  timing,
  issues,
  readyAt,
} from "../src/zones.ts";
function timed(
  date,
  from = "paris",
  to = "dubai",
  start = 600,
  duration = 420,
) {
  const trip = create(from);
  trip.date = date;
  trip.days = [day()];
  assert.ok(appendCity(trip, to, 1, { start, duration, price: 230 }));
  return trip;
}
test("all ten city clocks roundtrip, Paris winter/summer to Dubai", () => {
  assert.equal(Object.keys(zones).length, 10);
  for (const zone of Object.values(zones)) {
    const [instant] = resolveLocal("2026-06-15", 525, zone);
    assert.equal(endpoint(instant, zone).minutes, 525);
  }
  const x = timed("2026-01-14");
  assert.equal(timing(x, 1).arrivalMinute, 1200);
  const amount = total(x);
  x.date = "2026-07-14";
  assert.equal(timing(x, 1).arrivalMinute, 1140);
  shiftCity(x, 0, 1);
  assert.equal(timing(x, 1).arrivalMinute, 900);
  assert.equal(total(x), amount);
});
test("New York gap and fold are explicit, and real elapsed time crosses DST", () => {
  const x = timed("2026-03-07", "new-york", "lisbon", 150, 120);
  assert.equal(timing(x, 1).status, "gap");
  assert.ok(connectionIssue(x, 1));
  const tr = x.days[1].transfer;
  tr.start = 90;
  assert.equal(timing(x, 1).arrivalMinute, 510);
  x.date = "2026-10-31";
  const fold = timing(x, 1);
  assert.equal(fold.status, "repeat");
  assert.deepEqual(
    fold.choices.map((c) => c.offset),
    [-240, -300],
  );
  tr.occurrence = fold.choices[0].instant;
  assert.equal(timing(x, 1).arrivalMinute, 450);
  tr.occurrence = fold.choices[1].instant;
  assert.equal(timing(x, 1).arrivalMinute, 510);
  const restored = importTrip(JSON.stringify({ version: 3, trip: x }));
  assert.equal(timing(restored, 1).arrivalMinute, 510);
  assert.equal(total(x), total(restored));
});
test("overnight departure and international date change, no fixed move", () => {
  const x = timed("2026-12-31", "new-york", "paris", 1320, 420);
  assert.equal(timing(x, 1).arrival.date, "2027-01-02");
  assert.ok(issues(x, 1).wrongDay);
  x.days[1].transfer.previous = true;
  const info = timing(x, 1);
  assert.equal(info.departDate, "2026-12-31");
  assert.equal(info.arrival.date, "2027-01-01");
  assert.equal(readyAt(x, 1), 660);
  assert.equal(info.dayChange, 1);
  x.days[1].stops = [
    { place: 1, start: 540, duration: 90, price: 20, fixed: true },
  ];
  assert.ok(issues(x, 1).fixedConflict);
  assert.equal(fitArrival(x.days[1], 660), null);
  const west = timed("2026-01-01", "sydney", "new-york", 30, 120);
  assert.equal(timing(west, 1).dayChange, -1);
  assert.equal(calendar("2028-02-28", 1), "2028-02-29");
});
test("old files keep wall arithmetic, explicit conversion reversible with stable budget", () => {
  const x = timed("2026-01-14");
  const old = importTrip(JSON.stringify({ version: 2, trip: x }));
  assert.equal(timing(old, 1).arrivalMinute, 1020);
  old.clock = "converted";
  assert.equal(timing(old, 1).arrivalMinute, 1200);
  old.clock = "legacy";
  assert.equal(timing(old, 1).arrivalMinute, 1020);
  assert.equal(total(x), total(old));
  assert.throws(() =>
    importTrip(JSON.stringify({ version: 3, trip: { ...old, clock: "bad" } })),
  );
  old.days[1].transfer.previous = "no";
  assert.ok(!valid(old));
});
test("detect a repeated first visit and two transfers crossing in absolute time", () => {
  const x = timed("2026-10-31", "paris", "new-york", 300, 60);
  x.days[1].stops = [
    { place: 0, start: 90, duration: 60, price: 10, fixed: true },
  ];
  assert.ok(issues(x, 1).uncertainVisit);
  const y = timed("2026-01-14", "new-york", "paris", 720, 420);
  appendCity(y, "tokyo", 1, {
    start: 900,
    previous: true,
    duration: 300,
    price: 20,
  });
  assert.ok(issues(y, 2).transferConflict);
});
test("bundled IANA rules agree on Casablanca to Rome in December 2026", () => {
  const x = timed("2026-12-13", "marrakech", "rome", 420, 270);
  const result = timing(x, 1);
  assert.equal(result.departure.offset, 60);
  assert.equal(result.arrivalMinute, 690);
});

import { balances, split, cents, minimum, blankBook } from "../src/ledger.ts";
test("integer cents and deterministic splits", () => {
  assert.equal(cents("١٠٠٫٠١"), 10001);
  for (const invalid of ["-1", "1.001", "1e3", "0x1", "Infinity", ""])
    assert.equal(cents(invalid), -1);
  assert.deepEqual(split(cents("100"), [2, 0, 1]), [
    [0, 3334],
    [1, 3333],
    [2, 3333],
  ]);
  assert.deepEqual(split(1, [1, 2]), [
    [1, 1],
    [2, 0],
  ]);
});
function logged() {
  const x = timed("2026-07-14", "new-york", "paris", 1140, 420);
  x.party = 3;
  x.book = {
    aliases: ["A", "B", "C"],
    entries: [
      {
        label: "Lunch",
        cents: 10000,
        equal: true,
        shares: split(10000, [0, 1, 2]),
        payer: 1,
      },
      {
        label: "Taxi",
        cents: 5300,
        equal: false,
        shares: [
          [0, 300],
          [1, 5000],
        ],
        payer: 2,
      },
    ],
  };
  return x;
}
test("settlement exactly clears net balances without changing plan or timing", () => {
  const x = logged(),
    y = structuredClone(x);
  delete y.book;
  assert.equal(total(x), total(y));
  assert.deepEqual(timing(x, 1), timing(y, 1));
  const { spent, people, transfers } = balances(x.book, 3);
  assert.equal(spent, 15300);
  const net = people.map((p) => p.paid - p.share);
  for (const { from, to, amount } of transfers) {
    net[from] += amount;
    net[to] -= amount;
  }
  assert.deepEqual(net, [0, 0, 0]);
  assert.deepEqual(balances(blankBook(), 1).transfers, []);
});
test("party protection and version 4 round trip", () => {
  const x = logged();
  assert.equal(minimum(x.book), 3);
  x.party = 2;
  assert.equal(valid(x), false);
  x.party = 4;
  assert.ok(valid(x));
  const y = importTrip(JSON.stringify({ version: 4, trip: x }));
  assert.deepEqual(y.book, x.book);
  assert.deepEqual(timing(y, 1), timing(x, 1));
  assert.equal(balances(y.book, 4).people[3].share, 0);
});
test("malformed records rejected", () => {
  for (const patch of [
    { payer: 3 },
    {
      shares: [
        [1, 5000],
        [1, 5000],
      ],
    },
    { cents: 10001 },
    { cents: 1.5 },
    { label: " " },
    {
      shares: [
        [0, 9999],
        [1, 1],
      ],
    },
  ]) {
    const x = logged();
    Object.assign(x.book.entries[0], patch);
    assert.throws(() => importTrip(JSON.stringify({ version: 4, trip: x })));
  }
});

import { proposal, applyFlex, undoFlex, current } from "../src/flex.ts";
function flexible() {
  const t = logged();
  // These cases predate the default travel estimate and set their own gaps.
  delete t.transit;
  t.days[0].stops = [
    { place: 0, start: 540, duration: 90, price: 40, fixed: true },
    { place: 1, start: 660, duration: 150, price: 25 },
    { place: 2, start: 840, duration: 60, price: 0 },
    { place: 3, start: 960, duration: 45, price: 15 },
  ];
  return t;
}
test("time alternative with immutable bookings, clock and group book", () => {
  const t = flexible(),
    orig = structuredClone(t);
  assert.deepEqual(proposal(t, 0, "time", 200).flex.deferred, [1]);
  assert.equal(proposal(t, 0, "time", 89).error, "fixed");
  assert.equal(proposal(t, 0, "time", 345).error, "fits");
  assert.equal(proposal(t, 0, "time", -1).error, "limit");
  assert.equal(proposal(t, 1, "time", 2).error, "empty");
  assert.deepEqual(t, orig);
  assert.ok(applyFlex(t, 0, "time", 200, false));
  assert.equal(total(t), total(orig));
  assert.ok(applyFlex(t, 0, "time", 200, true));
  assert.deepEqual(t.days[0].stops[0], orig.days[0].stops[0]);
  assert.deepEqual(t.days[1], orig.days[1]);
  assert.deepEqual(t.book, orig.book);
  assert.equal(total(t), total(orig) - 75);
  const copy = importTrip(JSON.stringify({ version: 5, trip: t }));
  assert.ok(undoFlex(copy, 0));
  assert.deepEqual(
    copy.days[0].stops.map((o) => o.start),
    [540, 660, 840, 960],
  );
  assert.deepEqual(copy.book, t.book);
});
test("cost includes room, transport and actual party, protects subsequent edits", () => {
  const t = flexible();
  t.days[0].transport = 25;
  assert.equal(proposal(t, 0, "cost", 444).floor, 445);
  assert.deepEqual(proposal(t, 0, "cost", 445).flex.deferred, [1, 3]);
  assert.ok(applyFlex(t, 0, "cost", 445, true));
  assert.equal(cost(t, 0), 445);
  t.days[0].stops[0].start++;
  assert.ok(!current(t.days[0].flex, t.days[0].stops));
  assert.ok(!undoFlex(t, 0));
  assert.equal(t.days[0].stops[0].start, 541);
  t.days[0].flex.deferred = [0];
  assert.ok(!valid(t));
});
test("flex catches unresolved transfers and overlaps, tolerates an empty result", () => {
  const t = flexible();
  t.days[0].stops[2].start = 541;
  assert.equal(proposal(t, 0, "time", 200).error, "conflict");
  t.days[0].stops = [{ place: 0, start: 540, duration: 30, price: 1 }];
  assert.ok(applyFlex(t, 0, "time", 0, true));
  assert.equal(t.days[0].stops.length, 0);
  assert.ok(undoFlex(t, 0));
  t.days[1].transfer.previous = true;
  t.days[1].transfer.start = 480;
  t.days[0].stops.push({ place: 1, start: 660, duration: 60, price: 1 });
  assert.equal(proposal(t, 0, "time", 30).error, "conflict");
});

import { windowsFor, reserve, unschedule, booked } from "../src/reschedule.ts";
function queued() {
  const t = flexible();
  t.days.splice(1, 0, {
    ...day(),
    stops: [{ place: 0, start: 600, duration: 120, price: 30, fixed: true }],
  });
  assert.ok(applyFlex(t, 0, "time", 200, true));
  return t;
}
test("queue v5→6 charges once through restore, reapply, undo, unchanged settlement", () => {
  const t = importTrip(JSON.stringify({ version: 5, trip: queued() }));
  const before = total(t),
    ledger = balances(t.book, t.party);
  assert.ok(!reserve(t, 0, 1, 2, 720));
  assert.ok(!reserve(t, 0, 1, 1, 540));
  assert.ok(reserve(t, 0, 1, 1, 720));
  assert.ok(!reserve(t, 0, 1, 1, 960));
  assert.equal(total(t), before + 75);
  const y = importTrip(JSON.stringify({ version: 6, trip: t }));
  assert.ok(undoFlex(y, 0));
  assert.equal(total(y), before + 75);
  assert.equal(y.days[1].stops.length, 1);
  assert.ok(applyFlex(y, 0, "time", 200, true));
  assert.equal(total(y), before);
  assert.ok(reserve(y, 0, 1, 1, 750));
  assert.ok(unschedule(y, 0, 1));
  assert.equal(total(y), before);
  assert.deepEqual(balances(y.book, y.party), ledger);
});
test("changes to a moved stop block undo and duplicate links fail import", () => {
  const t = queued();
  assert.ok(reserve(t, 0, 1, 1, 720));
  const s = booked(t, t.days[0].flex, 1).stop;
  s.fixed = true;
  assert.ok(!undoFlex(t, 0));
  assert.ok(!unschedule(t, 0, 1));
  s.fixed = false;
  s.price++;
  assert.ok(!undoFlex(t, 0));
  s.price--;
  s.start++;
  assert.ok(!unschedule(t, 0, 1));
  t.days[1].stops.push(structuredClone(s));
  assert.throws(() => importTrip(JSON.stringify({ version: 6, trip: t })));
});
test("no city day, prior-day departure, full day, daylight changes and arrival", () => {
  const t = queued();
  assert.equal(windowsFor(t, 0, 1, 2).reason, "invalid");
  t.days[2].transfer.previous = true;
  t.days[2].transfer.start = 840;
  assert.equal(windowsFor(t, 0, 1, 1).check(720), "transfer");
  t.days[1].stops = [
    { place: 0, start: 0, duration: 1440, price: 0, fixed: true },
  ];
  assert.deepEqual(windowsFor(t, 0, 1, 1).choices, []);
  t.days[1].stops = [];
  t.date = "2026-03-07";
  assert.equal(windowsFor(t, 0, 1, 1).check(120), "clock");
  t.date = "2026-10-31";
  assert.equal(windowsFor(t, 0, 1, 1).check(90), "clock");
  const a = timed("2026-07-14", "paris", "dubai", 600, 420);
  a.days.push({
    ...day(),
    city: "dubai",
    stops: [{ place: 0, start: 480, duration: 60, price: 10 }],
  });
  assert.ok(applyFlex(a, 2, "time", 0, true));
  assert.equal(windowsFor(a, 2, 0, 1).check(1080), "transfer");
  assert.ok(reserve(a, 2, 0, 1, 1140));
});

test("partial undo protects unrelated visits and the other deferred ticket", () => {
  const t = queued();
  assert.ok(undoFlex(t, 0));
  assert.ok(applyFlex(t, 0, "cost", 420, true));
  assert.ok(reserve(t, 0, 1, 1, 720));
  assert.ok(reserve(t, 0, 3, 1, 900));
  t.days[1].stops[0].price += 7;
  const planned = total(t);
  move(t, 1, 1, 0);
  assert.equal(t.days[0].stops.length, 2);
  assert.ok(unschedule(t, 0, 1));
  assert.equal(total(t), planned - 75);
  assert.ok(booked(t, t.days[0].flex, 3));
  assert.ok(undoFlex(t, 0));
  assert.equal(total(t), planned);
  assert.equal(t.days[1].stops[0].price, 37);
});

import { section, neighbors, setTransit, undoTransit } from "../src/transit.ts";
test("transit fixed, speed, same point, exact boundary, overlap and reorder", () => {
  const t = flexible(),
    [a, b, c] = t.days[0].stops;
  const old = structuredClone(t.days);
  setTransit(t, { mode: "fixed", value: 30 });
  assert.equal(section(t, 0, a, b).short, 0);
  assert.equal(section(t, 0, a, { ...b, start: 659 }).short, 1);
  assert.equal(section(t, 0, a, { ...b, start: 620 }).short, 40);
  setTransit(t, { mode: "speed", value: 4.5 });
  const line = section(t, 0, a, b);
  assert.equal(line.required, Math.ceil((line.dist * 60) / 4.5));
  assert.notEqual(line.dist, section(t, 0, a, c).dist);
  assert.equal(section(t, 0, a, { ...b, place: a.place }).required, 0);
  assert.deepEqual(t.days, old);
  undoTransit(t);
  assert.equal(t.transit.value, 30);
  setTransit(t);
  assert.equal(section(t, 0, a, b).required, 0);
  assert.deepEqual(t.days, old);
});
test("both neighbors matter, narrow minute not on quarter, reserve and return", () => {
  const t = queued();
  t.days[1].stops.push({
    place: 3,
    start: 904,
    duration: 60,
    price: 4,
    fixed: true,
  });
  const ledger = balances(t.book, t.party),
    sum = total(t);
  setTransit(t, { mode: "fixed", value: 17 });
  let w = windowsFor(t, 0, 1, 1);
  assert.equal(w.check(736), "buffer");
  assert.equal(w.check(738), "buffer");
  assert.equal(w.check(737), "");
  assert.ok(w.choices.includes(737));
  assert.ok(!reserve(t, 0, 1, 1, 738));
  assert.ok(reserve(t, 0, 1, 1, 737));
  assert.equal(total(t), sum + 75);
  const restored = importTrip(JSON.stringify({ version: 7, trip: t }));
  assert.equal(restored.transit.value, 17);
  assert.ok(unschedule(restored, 0, 1));
  assert.equal(total(restored), sum);
  assert.deepEqual(balances(restored.book, restored.party), ledger);
  undoTransit(restored);
  assert.equal(windowsFor(restored, 0, 1, 1).check(720), "");
});
test("old files stay off and malformed settings fail", () => {
  const t = queued();
  assert.equal(
    importTrip(JSON.stringify({ version: 6, trip: t })).transit,
    undefined,
  );
  for (const [mode, value] of [
    ["fixed", -1],
    ["fixed", 5.2],
    ["fixed", 721],
    ["speed", 0],
    ["speed", 1.02],
    ["speed", 121],
    ["live", 10],
  ]) {
    t.transit = { mode, value };
    assert.ok(!valid(t));
  }
  t.transit = { mode: "fixed", value: 0 };
  assert.ok(valid(t));
  assert.equal(windowsFor(t, 0, 1, 1).check(720), "");
  t.transit = { mode: "fixed", value: 720 };
  assert.equal(windowsFor(t, 0, 1, 1).choices.length, 0);
  assert.equal(
    neighbors(t, 1, { place: 1, start: 420, duration: 60, price: 0 }).length,
    1,
  );
});

test("speed check uses each adjacent place and never edits the fixed appointment", () => {
  const t = queued(),
    fixed = structuredClone(t.days[1].stops[0]);
  t.days[1].stops.push({ place: 2, start: 1000, duration: 40, price: 5 });
  setTransit(t, { mode: "speed", value: 5 });
  const w = windowsFor(t, 0, 1, 1);
  const [left, right] = w.legs(750);
  assert.notEqual(left.dist, right.dist);
  assert.equal(w.check(720), "buffer");
  assert.equal(w.check(850), "buffer");
  assert.ok(w.choices.every((a) => w.check(a) === ""));
  assert.deepEqual(t.days[1].stops[0], fixed);
  const copy = importTrip(JSON.stringify({ version: 7, trip: t }));
  assert.equal(copy.transit.value, 5);
  undoTransit(copy);
  assert.equal(copy.transit, undefined);
});
test("a gap crossing spring forward uses elapsed minutes, ambiguous time flags review", () => {
  const t = queued();
  setTransit(t, { mode: "fixed", value: 61 });
  t.date = "2026-03-07";
  const a = { place: 0, start: 30, duration: 60, price: 0 },
    b = { place: 1, start: 210, duration: 30, price: 0 };
  assert.equal(section(t, 1, a, b).available, 60);
  assert.equal(section(t, 1, a, b).short, 1);
  t.date = "2026-10-31";
  assert.ok(section(t, 1, a, b).uncertain);
});

import {
  applyStay,
  undoStay,
  clearStayCity,
  lodgingTotal,
  nights,
  overnight,
  roomRate,
} from "../src/lodging.ts";
test("zero nights and old files preserve room assumption", () => {
  const x = create("rome");
  x.days = [day()];
  assert.ok(applyStay(x, "rome", { rate: 100, rooms: 3 }));
  assert.equal(total(x), 0);
  assert.deepEqual(nights(x), []);
  x.days.push(day());
  assert.equal(total(x), 300);
  const legacy = importTrip(JSON.stringify({ version: 1, trip: x }));
  assert.equal(total(legacy), legacy.room);
  assert.equal(legacy.stay, undefined);
});
test("midnight transfer preserves calendar assignment across the year", () => {
  const x = logged();
  x.date = "2026-12-31";
  x.days.push({ ...day(), city: "paris" });
  x.days[1].transfer.previous = true;
  assert.ok(applyStay(x, "new-york", { rate: 85, rooms: 2 }));
  assert.deepEqual(
    nights(x).map((v) => [v.slug, v.date, v.end, v.amount]),
    [
      ["new-york", "2026-12-31", "2027-01-01", 170],
      ["paris", "2027-01-01", "2027-01-02", 300],
    ],
  );
  assert.equal(overnight(x, 2), 0);
  assert.equal(breakdown(x)[0], 470);
  x.date = "2028-02-28";
  assert.equal(nights(x)[1].date, "2028-02-29");
  assert.equal(nights(x)[1].end, "2028-03-01");
});
test("stay by slug follows reorder and day changes, pruned on removal", () => {
  const x = logged();
  x.days.push({ ...day(), city: "paris" });
  applyStay(x, "paris", { rate: 120, rooms: 2 });
  assert.equal(lodgingTotal(x), 540);
  shiftCity(x, 1, 0);
  assert.equal(lodgingTotal(x), 480);
  assert.equal(overnight(x, 2), 0);
  x.days.splice(1, 1);
  assert.equal(lodgingTotal(x), 240);
  applyStay(x, "paris", { rate: 0, rooms: 1 });
  assert.equal(lodgingTotal(x), 0);
  clearStayCity(x, "paris");
  x.days.shift();
  x.slug = "new-york";
  delete x.days[0].transfer;
  undoStay(x);
  assert.ok(valid(x));
  assert.equal(roomRate(x, "paris").rate, 300);
});
test("custom and default changes are independent of settlements, itinerary, other settings and travelers", () => {
  const x = flexible();
  x.days.push({ ...day(), city: "paris" });
  setTransit(x, { mode: "fixed", value: 12 });
  const schedule = structuredClone(x.days),
    b = balances(x.book, 3);
  applyStay(x, "paris", { rate: 200, rooms: 3 });
  applyStay(x, null, { rate: 110, rooms: 2 });
  assert.equal(lodgingTotal(x), 820);
  const y = importTrip(JSON.stringify({ version: 8, trip: x }));
  assert.deepEqual(y.stay, x.stay);
  assert.deepEqual(y.transit, x.transit);
  assert.equal(
    breakdown(y).reduce((s, v) => s + v, 0),
    total(y),
  );
  y.party = 4;
  undoStay(y);
  assert.equal(lodgingTotal(y), 900);
  assert.equal(y.party, 4);
  assert.deepEqual(balances(y.book, 3), b);
  applyStay(y, "paris", null);
  assert.equal(lodgingTotal(y), 600);
  assert.deepEqual(x.days, schedule);
  assert.equal(y.days[0].stops[0].start, 540);
  assert.ok(y.days[0].stops[0].fixed);
});
test("bad room inputs and duplicate or unrelated cities fail safely", () => {
  const x = logged();
  for (const [rate, rooms] of [
    [1, 0],
    [-1, 1],
    [1, 1.5],
    [1, 51],
    [100000000, 2],
  ])
    assert.ok(!applyStay(x, "paris", { rate, rooms }));
  assert.ok(!applyStay(x, "rome", { rate: 1, rooms: 1 }));
  assert.ok(!x.stay);
  applyStay(x, "paris", { rate: 100, rooms: 1 });
  x.stay.cities.push(x.stay.cities[0]);
  assert.throws(() => importTrip(JSON.stringify({ version: 8, trip: x })));
});

import {
  affordable,
  inactive,
  dropInactive,
  setSpan,
  spans,
} from "../src/lodging.ts";
function winter() {
  const x = logged();
  x.date = "2026-12-29";
  for (let i = 0; i < 5; i++) x.days.push({ ...day(), city: "paris" });
  return x;
}
const firstNight = "2026-12-31",
  lastNight = "2027-01-01",
  weekend = { rate: 210, rooms: 2 };
test("ranges split, merge, partially replace, remove and undo across New Year", () => {
  const x = winter(),
    b = balances(x.book, 3);
  assert.ok(setSpan(x, "paris", firstNight, lastNight, weekend));
  assert.deepEqual(
    spans(x, "paris").map((s) => s.amount),
    [300, 840, 600],
  );
  assert.ok(
    setSpan(x, "paris", lastNight, "2027-01-02", { rate: 100, rooms: 1 }),
  );
  assert.deepEqual(
    spans(x, "paris").map((s) => s.amount),
    [300, 420, 200, 300],
  );
  assert.equal(
    setSpan(x, "paris", lastNight, "2027-01-02", { rate: 100, rooms: 1 }),
    false,
  );
  assert.equal(applyStay(x, null, { rate: x.room, rooms: 1 }), false);
  undoStay(x);
  assert.equal(lodgingTotal(x), 2040);
  setSpan(x, "paris", firstNight, "2027-01-02", null);
  assert.equal(lodgingTotal(x), 1800);
  const y = importTrip(JSON.stringify({ version: 9, trip: x }));
  undoStay(y);
  assert.equal(lodgingTotal(y), 2040);
  assert.deepEqual(balances(y.book, 3), b);
  assert.equal(
    lodgingTotal(importTrip(JSON.stringify({ version: 8, trip: y }))),
    1800,
  );
});
test("date and city keys survive shortening and never leak across cities", () => {
  const x = winter();
  assert.ok(!setSpan(x, "paris", x.date, lastNight, weekend));
  assert.ok(!setSpan(x, "paris", lastNight, firstNight, weekend));
  setSpan(x, "paris", firstNight, lastNight, weekend);
  x.days.length = 4;
  assert.equal(inactive(x).length, 1);
  assert.equal(lodgingTotal(x), 1020);
  x.date = firstNight;
  assert.equal(inactive(x).length, 1);
  assert.equal(overnight(x, 0), 300);
  assert.equal(overnight(x, 1), 420);
  x.date = "2027-02-01";
  assert.equal(inactive(x).length, 2);
  dropInactive(x);
  assert.equal(inactive(x).length, 0);
  undoStay(x);
  assert.equal(inactive(x).length, 2);
  clearStayCity(x, "paris");
  assert.equal(inactive(x).length, 0);
});
test("ranges take priority over city defaults, reject duplicate and invalid dates", () => {
  const x = winter();
  setSpan(x, "paris", firstNight, lastNight, weekend);
  applyStay(x, "paris", { rate: 0, rooms: 1 });
  assert.equal(lodgingTotal(x), 1140);
  const p = x.stay.periods;
  for (const date of [p[0].date, "2027-02-29", "2027-13-01"]) {
    p[1].date = date;
    assert.throws(() => importTrip(JSON.stringify({ version: 9, trip: x })));
  }
});
test("affordable price rounds down and identifies infeasible budgets", () => {
  assert.equal(affordable(1101, 900, 2, 2), 50);
  assert.equal(affordable(900, 900, 2, 2), 0);
  assert.equal(affordable(899, 900, 2, 2), null);
});

import { weekday, setWeekly, hasWeekly } from "../src/lodging.ts";
function dualWeekend() {
  const x = logged();
  x.date = "2026-12-23";
  for (let i = 0; i < 11; i++) x.days.push({ ...day(), city: "paris" });
  return x;
}
const twoWeeks = {
  first: "2026-12-25",
  last: "2027-01-02",
  days: [5, 6],
  rate: 220,
  rooms: 1,
  slug: "paris",
};
test("two weekends and New Year respect manual dates, totals, v10, undo and book", () => {
  const x = dualWeekend(),
    b = balances(x.book, 3);
  assert.equal(weekday(twoWeeks.first), 5);
  assert.ok(
    setSpan(x, "paris", twoWeeks.first, twoWeeks.first, {
      rate: 110,
      rooms: 1,
    }),
  );
  const before = total(x);
  assert.ok(setWeekly(x, "paris", twoWeeks));
  assert.equal(lodgingTotal(x), 3170);
  assert.equal(total(x), before - 240);
  assert.deepEqual(
    nights(x)
      .filter((v) => v.weekly && !v.override)
      .map((v) => v.date),
    ["2026-12-26", "2027-01-01", "2027-01-02"],
  );
  assert.equal(breakdown(x)[0], 3170);
  const y = importTrip(JSON.stringify({ version: 10, trip: x }));
  assert.deepEqual(y.stay, x.stay);
  assert.equal(lodgingTotal(y), 3170);
  assert.equal(
    lodgingTotal(importTrip(JSON.stringify({ version: 9, trip: x }))),
    3410,
  );
  assert.equal(setWeekly(y, "paris", { ...twoWeeks, days: [6, 5] }), false);
  undoStay(y);
  assert.equal(lodgingTotal(y), 3410);
  setSpan(x, "paris", twoWeeks.first, twoWeeks.first, null);
  assert.equal(lodgingTotal(x), 3280);
  undoStay(x);
  assert.equal(lodgingTotal(x), 3170);
  setWeekly(x, "paris", null);
  assert.ok(hasWeekly(x));
  undoStay(x);
  assert.equal(lodgingTotal(x), 3170);
  assert.deepEqual(balances(x.book, 3), b);
});
test("weekly dates survive shorter trips and city reorder without moving to a different city", () => {
  const x = dualWeekend();
  setWeekly(x, "paris", twoWeeks);
  x.days.length = 5;
  assert.equal(lodgingTotal(x), 1040);
  x.date = "2026-12-25";
  assert.equal(overnight(x, 0), 300);
  assert.equal(overnight(x, 1), 220);
  shiftCity(x, 1, 0);
  assert.equal(overnight(x, 0), 220);
  x.date = "2027-06-01";
  assert.equal(lodgingTotal(x), 1200);
  x.date = "2026-12-25";
  assert.equal(lodgingTotal(x), 1040);
  applyStay(x, "paris", { rooms: 1, rate: 60 });
  assert.equal(lodgingTotal(x), 560);
  clearStayCity(x, "paris");
  assert.ok(!hasWeekly(x));
});
test("non-weekend rule, free nights, invalid days and empty matches", () => {
  const x = dualWeekend();
  for (const days of [[], [1, 1], [7], [-1], [0.5]])
    assert.ok(!setWeekly(x, "paris", { ...twoWeeks, days }));
  assert.ok(
    !setWeekly(x, "paris", { ...twoWeeks, last: twoWeeks.first, days: [1] }),
  );
  assert.ok(
    setWeekly(x, "paris", { ...twoWeeks, days: [1], rooms: 50, rate: 0 }),
  );
  assert.equal(lodgingTotal(x), 3300);
  const w = x.stay.weekly[0];
  for (const bad of [
    { days: [1, 1] },
    { last: "2027-02-29" },
    { slug: "rome" },
    { rooms: 51 },
    { first: "2028-01-01" },
  ]) {
    const y = structuredClone(x);
    y.stay.weekly = [{ ...w, ...bad }];
    assert.throws(() => importTrip(JSON.stringify({ version: 10, trip: y })));
  }
  x.stay.weekly.push(w);
  assert.throws(() => importTrip(JSON.stringify({ version: 10, trip: x })));
});

import {
  scope,
  reviewMove,
  commitMove,
  restoreMove,
  canRestore,
  counts,
} from "../src/move.ts";
test("move across year keeps weekdays, moves manual dates, respects book and undo after reopening", () => {
  const t = dualWeekend();
  setWeekly(t, "paris", twoWeeks);
  setSpan(t, "paris", twoWeeks.first, twoWeeks.first, { rate: 100, rooms: 2 });
  const old = structuredClone(t),
    expected = scope(t);
  const a = reviewMove(t, "2027-01-05", false).trip,
    b = reviewMove(t, "2027-01-05", true).trip;
  assert.deepEqual(t, old);
  assert.equal(counts(a).off.length, 1);
  assert.equal(counts(a).paused.length, 1);
  assert.equal(lodgingTotal(a), 3600);
  assert.equal(b.stay.weekly[0].first, "2027-01-07");
  assert.equal(b.stay.weekly[0].last, "2027-01-15");
  assert.deepEqual(b.stay.weekly[0].days, [5, 6]);
  assert.equal(counts(b).weekly, 3);
  assert.equal(counts(b).manual, 1);
  assert.equal(lodgingTotal(b), 3260);
  assert.ok(commitMove(t, b.date, true, expected));
  assert.deepEqual(t.book, old.book);
  assert.deepEqual(t.days, old.days);
  assert.equal(
    total(importTrip(JSON.stringify({ version: 10, trip: t }))),
    total(t),
  );
  const reopened = JSON.parse(JSON.stringify(t));
  reopened.book.aliases[0] = "After";
  assert.ok(restoreMove(reopened));
  assert.equal(reopened.book.aliases[0], "After");
  assert.deepEqual(reopened.stay, old.stay);
  assert.deepEqual(reopened.priorStay, old.priorStay);
  assert.equal(reopened.date, old.date);
  assert.ok(!restoreMove(reopened));
  applyStay(t, "paris", { rate: 100, rooms: 1 });
  assert.ok(!canRestore(t));
  assert.ok(!restoreMove(t));
});
test("manual prices override moved rule through Feb 29 and a one-week step", () => {
  const x = dualWeekend();
  x.date = "2024-02-21";
  setWeekly(x, "paris", {
    ...twoWeeks,
    days: [4],
    first: "2024-02-22",
    last: "2024-03-01",
  });
  setSpan(x, "paris", "2024-02-22", "2024-02-22", { rate: 0, rooms: 1 });
  assert.ok(commitMove(x, "2024-02-28", true, scope(x)));
  assert.equal(x.stay.periods[0].date, "2024-02-29");
  assert.equal(overnight(x, 1), 0);
  assert.equal(counts(x).weekly, 1);
  assert.equal(x.stay.weekly[0].last, "2024-03-08");
  assert.ok(!commitMove(x, "2025-02-29", true, scope(x)));
  assert.ok(!commitMove(x, "2024-02-26", true, "stale"));
  assert.ok(commitMove(x, "2024-02-21", true, scope(x)));
  assert.equal(x.stay.periods[0].date, "2024-02-22");
});
test("inactive prices never overwritten by shift and unrelated cities stay separate", () => {
  const x = dualWeekend();
  setSpan(x, "paris", "2026-12-25", "2026-12-25", { rate: 70, rooms: 1 });
  x.stay.periods.push({
    slug: "paris",
    date: "2027-01-07",
    rate: 10,
    rooms: 1,
  });
  const old = structuredClone(x);
  assert.equal(reviewMove(x, "2027-01-05", true).error, "collision");
  assert.ok(!commitMove(x, "2027-01-05", true, scope(x)));
  assert.deepEqual(x, old);
  assert.ok(commitMove(x, "2027-01-05", false, scope(x)));
  assert.equal(overnight(x, 2), 10);
  assert.equal(counts(x).off.length, 1);
  restoreMove(x);
  x.stay.periods[1].slug = "new-york";
  assert.ok(commitMove(x, "2027-01-05", true, scope(x)));
  assert.equal(overnight(x, 2), 70);
  assert.equal(counts(x).off.length, 1);
  x.days.pop();
  assert.ok(!restoreMove(x));
});

import {
  ledgerKey,
  recordSettlement,
  reverseSettlement,
} from "../src/ledger.ts";
function groupMeal() {
  const x = logged();
  x.book = {
    aliases: ["Lina", "Omar", "Noor"],
    entries: [
      {
        label: "Dinner",
        cents: 10000,
        payer: 0,
        equal: true,
        shares: split(10000, [0, 1, 2]),
      },
    ],
  };
  return x;
}
const payNote = (x, amount, id) =>
  recordSettlement(
    x.book,
    x.party,
    balances(x.book, x.party).transfers[0],
    amount,
    ledgerKey(x.book, x.party),
    id,
    1700000000000,
  );
test("partial, complete, reversed and reopened settlements never change spending or shares", () => {
  const x = groupMeal(),
    original = balances(x.book, 3),
    budget = total(x);
  assert.equal(original.remaining, 6666);
  assert.deepEqual(original.net, [6666, -3333, -3333]);
  for (const [amount, id, left] of [
    [1001, "a", 5665],
    [2332, "b", 3333],
    [3333, "c", 0],
  ]) {
    x.book = payNote(x, amount, id);
    assert.ok(valid(x));
    const b = balances(x.book, 3);
    assert.equal(
      b.net.reduce((a, v) => a + v, 0),
      0,
    );
    assert.equal(b.remaining, left);
    assert.equal(b.spent, 10000);
    assert.deepEqual(b.people, original.people);
    assert.equal(total(x), budget);
  }
  const y = importTrip(JSON.stringify({ version: 11, trip: x }));
  assert.deepEqual(y.book, x.book);
  assert.equal(reverseSettlement(y.book, 3, "a", ledgerKey(y.book, 3)), null);
  y.book = reverseSettlement(y.book, 3, "c", ledgerKey(y.book, 3));
  assert.equal(balances(y.book, 3).remaining, 3333);
  assert.equal(reverseSettlement(y.book, 3, "c", ledgerKey(y.book, 3)), null);
  assert.equal(
    balances(importTrip(JSON.stringify({ version: 10, trip: x })).book, 3)
      .remaining,
    6666,
  );
});
test("zero, excess, repeated IDs and stale balances fail, Arabic cents work", () => {
  const x = groupMeal(),
    key = ledgerKey(x.book, 3),
    original = balances(x.book, 3).transfers[0];
  for (const v of [0, -1, 3334, 1.2, Infinity])
    assert.equal(payNote(x, v, "no"), null);
  x.book = payNote(x, cents("١٠٫٠١", true), "first");
  assert.equal(cents("۱۲٫۳۴", true), 1234);
  assert.equal(payNote(x, 1001, "first"), null);
  assert.equal(
    recordSettlement(x.book, 3, original, 1, key, "retry", 1000),
    null,
  );
  assert.equal(
    recordSettlement(
      x.book,
      3,
      original,
      1,
      ledgerKey(x.book, 3),
      "changed",
      1000,
    ),
    null,
  );
  const saved = ledgerKey(x.book, 3);
  x.book.entries[0].payer = 1;
  assert.equal(reverseSettlement(x.book, 3, "first", saved), null);
  assert.deepEqual(balances(x.book, 3).net, [-4335, 7668, -3333]);
  assert.equal(balances(x.book, 3).transfers[0].to, 1);
  x.book.entries = [];
  assert.equal(minimum(x.book), 2);
  assert.equal(balances(x.book, 3).spent, 0);
  assert.deepEqual(balances(x.book, 3).net, [-1001, 1001, 0]);
  x.party = 1;
  assert.ok(!valid(x));
});
test("invalid settlement files cannot alter balances", () => {
  const t = groupMeal();
  t.book = payNote(t, 500, "note");
  for (const patch of [
    { amount: 0 },
    { amount: 1.1 },
    { from: 0 },
    { to: 4 },
    { id: "" },
    { at: -1 },
    { voided: 1 },
  ]) {
    const x = structuredClone(t);
    Object.assign(x.book.settlements[0], patch);
    assert.throws(() => importTrip(JSON.stringify({ version: 11, trip: x })));
  }
  t.book.settlements.push(t.book.settlements[0]);
  assert.throws(() => importTrip(JSON.stringify({ version: 11, trip: t })));
});

import { statement, statementFile } from "../src/statement.ts";
test("traveler statements match net cents after each bill, record and reversal", () => {
  const x = groupMeal();
  function check() {
    const b = balances(x.book, x.party);
    for (let i = 0; i < x.party; i++) {
      const s = statement(x.book, x.party, i);
      assert.equal(s.net, b.net[i]);
      assert.equal(s.paid - s.share + s.sent - s.received, s.net);
      assert.equal(
        [...s.bills, ...s.records].reduce((a, r) => a + r.effect, 0),
        s.net,
      );
    }
  }
  check();
  assert.equal(statement(x.book, 3, 0).net, 6666);
  x.book = payNote(x, 1001, "partial");
  check();
  assert.equal(statement(x.book, 3, 1).sent, 1001);
  assert.equal(statement(x.book, 3, 0).received, 1001);
  x.book.entries.push({
    label: "Transfer",
    payer: 0,
    cents: 7500,
    equal: false,
    shares: [
      [1, 3000],
      [2, 4500],
    ],
  });
  check();
  const driver = statement(x.book, 3, 0).bills[1];
  assert.equal(driver.effect, 7500);
  assert.equal(driver.participant, false);
  assert.equal(statement(x.book, 3, 1).net, -5332);
  x.book.entries[1].shares = [
    [1, 3500],
    [2, 4000],
  ];
  check();
  assert.equal(statement(x.book, 3, 1).net, -5832);
  x.book.entries.splice(1, 1);
  check();
  x.book = reverseSettlement(x.book, 3, "partial", ledgerKey(x.book, 3));
  check();
  const s = statement(x.book, 3, 1);
  assert.equal(s.records[0].voided, true);
  assert.equal(s.records[0].effect, 0);
  assert.equal(s.sent, 0);
  assert.equal(s.net, -3333);
  x.book.entries = [];
  check();
  assert.equal(statement(x.book, 3, 2).records.length, 0);
});
test("statement download omits unrelated names, movements, IDs and itinerary", () => {
  const x = groupMeal();
  x.book = payNote(x, 3333, "private-id");
  x.book = payNote(x, 100, "other-id");
  x.book.entries.push({
    label: "Other dinner",
    payer: 2,
    cents: 100,
    equal: true,
    shares: [[2, 100]],
  });
  const copy = structuredClone(x);
  for (const lang of [0, 1]) {
    const s = statement(x.book, 3, 1);
    assert.equal(s.records.length, 1);
    const file = statementFile(s, "Omar", "USD", lang);
    assert.match(file, /33.33/);
    assert.doesNotMatch(
      file,
      /Noor|Lina|Other dinner|private-id|other-id|shares|aliases/,
    );
    assert.equal(file.includes(x.date), false);
  }
  assert.deepEqual(x, copy);
  assert.throws(() => statement(x.book, 3, 3));
});
test("zero-cent participant stays visible and a traveler outside the bill has no lines", () => {
  const book = {
    aliases: [],
    entries: [
      {
        label: "Sample",
        cents: 1,
        payer: 0,
        shares: split(1, [0, 1]),
        equal: true,
      },
    ],
  };
  assert.equal(statement(book, 3, 1).bills[0].share, 0);
  assert.equal(statement(book, 3, 2).bills.length, 0);
});

import {
  repairKey,
  repairPlan,
  applyRepair,
  canUndoRepair,
  undoRepair,
} from "../src/repair.ts";
function chain14(x = logged(), i = 0) {
  x.days[i].stops = [540, 610, 650].map((start, place) => ({
    start,
    place,
    duration: place ? 30 : 60,
    price: 7,
  }));
  setTransit(x, { mode: "fixed", value: 20 });
  return x;
}
test("repair cascades, preserves tickets, lodging, book and other days, undoes after reload", () => {
  const x = chain14(),
    snapshot = structuredClone(x),
    p = repairPlan(x, 0);
  assert.deepEqual(p.delays, [0, 10, 20]);
  assert.equal(p.total, 30);
  assert.equal(p.afterEnd, 700);
  assert.deepEqual(x, snapshot);
  assert.ok(applyRepair(x, 0, repairKey(x, 0)));
  assert.equal(total(x), total(snapshot));
  assert.deepEqual(x.book, snapshot.book);
  assert.deepEqual(x.days[1], snapshot.days[1]);
  const y = JSON.parse(JSON.stringify(x));
  assert.deepEqual(
    importTrip(JSON.stringify({ version: 11, trip: x })).days[0].stops.map(
      (s) => s.start,
    ),
    [540, 620, 670],
  );
  assert.ok(undoRepair(y, y.repairBack.after));
  assert.deepEqual(y, snapshot);
  assert.equal(canUndoRepair(y), false);
});
test("fixed and linked third stop prevent partial commit, stale review and undo rejected", () => {
  for (const lock of [
    { fixed: true },
    { slot: { id: "q", k: 0, date: "2026-07-14", start: 650 } },
  ]) {
    const x = chain14(),
      key = repairKey(x, 0);
    Object.assign(x.days[0].stops[2], lock);
    assert.equal(repairPlan(x, 0).reason, lock.fixed ? "fixed" : "linked");
    assert.equal(applyRepair(x, 0, repairKey(x, 0)), false);
    assert.equal(x.days[0].stops[1].start, 610);
    assert.equal(applyRepair(x, 0, key), false);
  }
  const x = chain14();
  applyRepair(x, 0, repairKey(x, 0));
  x.days[0].stops[2].duration++;
  assert.equal(undoRepair(x, x.repairBack.after), false);
});
test("speed, overlap, same point, slack and midnight boundary", () => {
  const x = chain14(),
    s = x.days[0].stops;
  s[1].start = 560;
  s[2].start = 1200;
  setTransit(x, { mode: "speed", value: 15 });
  assert.equal(
    repairPlan(x, 0).after[1].start,
    600 + section(x, 0, s[0], s[1]).required,
  );
  s[1].place = 0;
  assert.deepEqual(repairPlan(x, 0).delays, [0, 40, 0]);
  s[2].start = 1410;
  assert.equal(repairPlan(x, 0).afterEnd, 1440);
  s[2].start++;
  assert.equal(repairPlan(x, 0).reason, "end");
});
test("arrival, previous-day departure, spring gap and repeated local hour", () => {
  const x = chain14(timed("2026-01-03", "paris", "dubai", 360, 120), 1);
  assert.equal(repairPlan(x, 1).after[0].start, 660);
  chain14(x);
  x.days[1].transfer.previous = true;
  x.days[1].transfer.start = 690;
  assert.equal(repairPlan(x, 0).reason, "departure");
  const y = chain14(create("new-york"));
  y.date = "2026-03-08";
  const s = y.days[0].stops;
  s[0].start = 30;
  s[1].start = 100;
  assert.equal(repairPlan(y, 0).after[1].start, 180);
  y.date = "2026-11-01";
  s[0].duration = 20;
  assert.equal(repairPlan(y, 0).after[1].start, 120);
});

import { agenda, calendarFile, fold, escapeText } from "../src/agenda.ts";
test("calendar rejects missing, ambiguous or altered duration and never guesses legacy times", () => {
  const t = create("new-york");
  t.date = "2026-03-08";
  assert.equal(calendarFile(agenda(t, 0), 0, true), null);
  t.days[0].stops = [
    [120, 10],
    [90, 30],
    [90, 120],
    [540, 60],
  ].map(([start, duration]) => ({ place: 0, start, duration, price: 5 }));
  const rows = agenda(t, 0);
  assert.deepEqual(
    rows.map((e) => e.issue),
    ["gap", "gap", "duration", undefined],
  );
  assert.ok(rows[1].ending);
  assert.equal(calendarFile(rows, 0), null);
  assert.match(calendarFile(rows, 0, true), /DTSTART:20260308T130000Z/);
  t.date = "2026-11-01";
  assert.equal(agenda(t, 0)[1].issue, "repeat");
  t.clock = "legacy";
  assert.equal(calendarFile(agenda(t, 0), 0, true), null);
});
test("calendar respects selected DST occurrence and midnight, stable distinct UIDs, private fields excluded", () => {
  const t = timed("2026-10-31", "new-york", "paris", 90, 420);
  assert.equal(agenda(t, 0)[0].issue, "repeat");
  t.days[1].transfer.occurrence = timing(t, 1).choices[1].instant;
  const v = { place: 0, start: 1410, duration: 60, price: 99 };
  t.name = t.days[0].label = "PRIVATE";
  t.days[0].stops = [v, { ...v }];
  const snapshot = structuredClone(t),
    rows = agenda(t, 0);
  assert.deepEqual(
    rows.map((e) => e.uid),
    agenda(t, 1).map((e) => e.uid),
  );
  assert.equal(new Set(rows.map((e) => e.uid)).size, 3);
  assert.equal(rows[0].end.date, "2026-11-01");
  const str = calendarFile(rows, 0);
  assert.match(str, /DTSTART:20261101T063000Z/);
  assert.doesNotMatch(str, /PRIVATE/);
  assert.deepEqual(t, snapshot);
  v.start -= 10;
  assert.notEqual(agenda(t, 0)[0].uid, rows[0].uid);
  t.days[1].city = "dubai";
  assert.notEqual(agenda(t, 0)[2].uid, rows[2].uid);
  assert.equal(rows[2].to, "paris");
});
test("calendar escapes text and folds by UTF-8 bytes with CRLF", () => {
  const name = "وادي 🌊, السبت; \\ماء\r\nBEGIN:VEVENT".repeat(20);
  const escaped = escapeText(name);
  assert.ok(escaped.includes("\\, السبت\\; \\\\ماء\\nBEGIN:VEVENT"));
  const wrapped = fold("SUMMARY:" + escaped);
  assert.ok(
    wrapped.split("\r\n").every((line) => Buffer.byteLength(line) <= 75),
  );
  assert.equal(
    Buffer.from(wrapped).toString().replace(/\r\n /g, ""),
    "SUMMARY:" + escaped,
  );
});

import { estimate, startAfter, travelBy } from "../src/transit.ts";
import { snapshot } from "../src/snapshot.ts";
import { fixture } from "./fixture.mjs";
import { project as projectServer } from "../server/domain.ts";
function paris(...stops) {
  const t = create("paris");
  t.days[0].stops = stops.map(([place, start, duration, fixed]) => ({
    place,
    start,
    duration,
    price: 0,
    ...(fixed ? { fixed } : {}),
  }));
  return t;
}
test("new trips warn by default when the gap is shorter than the estimate", () => {
  // Reported case: Eiffel Tower to the Louvre, 3.04 km with 5 minutes free.
  const t = paris([0, 540, 90], [1, 635, 150]);
  assert.deepEqual(t.transit, { mode: "auto", value: 0 });
  const leg = section(t, 0, ...t.days[0].stops);
  assert.equal(leg.available, 5);
  assert.equal(leg.by, "ride");
  assert.equal(leg.required, 30);
  assert.equal(leg.short, 25);
  assert.ok(valid(t));
});
test("travel estimates differ by mode, stay rounded and cost nothing on the spot", () => {
  for (const mode of ["walk", "ride", "drive"]) {
    assert.equal(estimate(0, mode), 0);
    for (const dist of [0.01, 0.6, 3.04, 12])
      assert.equal(estimate(dist, mode) % 5, 0);
    assert.ok(estimate(12, mode) > estimate(3, mode));
  }
  assert.ok(estimate(3.04, "walk") > estimate(3.04, "ride"));
  assert.equal(travelBy(0.5, "auto"), "walk");
  assert.equal(travelBy(3, "auto"), "ride");
  assert.equal(travelBy(3, "drive"), "drive");
  const t = paris([0, 540, 90], [1, 635, 150]);
  t.transit = { mode: "walk", value: 5 };
  assert.ok(!valid(t));
});
test("one-tap fix moves the next visit, and later ones only when they must", () => {
  const t = paris([0, 540, 90], [1, 635, 60], [2, 720, 60], [3, 1000, 45]);
  const key = repairKey(t, 0),
    before = structuredClone(t.days[0].stops);
  assert.ok(applyRepair(t, 0, key, 1));
  const starts = t.days[0].stops.map((s) => s.start);
  assert.equal(starts[0], 540);
  assert.equal(starts[1], 660);
  assert.ok(starts[2] > 720);
  assert.equal(starts[3], 1000);
  for (let k = 1; k < 4; k++) {
    const [a, b] = t.days[0].stops.slice(k - 1, k + 1);
    assert.equal(section(t, 0, a, b).short, 0);
    assert.ok(!overlap(t.days[0], b));
  }
  assert.ok(undoRepair(t, t.repairBack.after));
  assert.deepEqual(t.days[0].stops, before);
});
test("one-tap fix leaves earlier legs alone and never pushes into a fixed visit", () => {
  const early = paris([0, 540, 90], [1, 635, 60], [2, 700, 60]);
  assert.ok(applyRepair(early, 0, repairKey(early, 0), 2));
  assert.equal(early.days[0].stops[1].start, 635);
  const t = paris([0, 540, 90], [1, 635, 60], [2, 720, 60, true]);
  const saved = structuredClone(t);
  const plan = repairPlan(t, 0, 1);
  assert.equal(plan.state, "blocked");
  assert.equal(plan.reason, "fixed");
  assert.equal(plan.index, 2);
  assert.ok(!applyRepair(t, 0, repairKey(t, 0), 1));
  assert.deepEqual(t, saved);
});
test("a place added from the guide starts after the journey, not inside it", () => {
  const t = create("cairo");
  t.days[0].stops = [{ place: 1, start: 540, duration: 60, price: 0 }];
  const stop = { place: 2, duration: 60, price: 0 };
  const start = startAfter(t, 0, stop);
  assert.ok(start > 630);
  assert.equal(
    section(t, 0, t.days[0].stops[0], { ...stop, start }).short,
    0,
  );
  delete t.transit;
  assert.equal(startAfter(t, 0, stop), 630);
});
test("trips with travel checks off stay off in files, copies and the cloud", () => {
  const t = paris([0, 540, 90], [1, 635, 150]);
  setTransit(t);
  assert.equal(t.transit, undefined);
  assert.deepEqual(t.priorTransit, { mode: "auto", value: 0 });
  assert.equal(section(t, 0, ...t.days[0].stops).short, 0);
  assert.equal(
    importTrip(JSON.stringify({ version: 7, trip: t })).transit,
    undefined,
  );
  const state = { active: t.id, lang: 0, selected: "paris", saved: [] };
  assert.ok(!("transit" in snapshot({ ...state, trips: [t] }).trips[0]));
  t.transit = { mode: "drive", value: 0 };
  assert.deepEqual(
    importTrip(JSON.stringify({ version: 7, trip: t })).transit,
    t.transit,
  );
  assert.deepEqual(snapshot({ ...state, trips: [t] }).trips[0].transit, t.transit);
});
test("cloud save accepts an estimate warning but still enforces a chosen gap", () => {
  const t = paris([0, 540, 90], [1, 635, 150]);
  const input = { ...fixture(), active: t.id, trips: [t] };
  assert.equal(projectServer(input, null).tables.activities.length, 2);
  t.transit = { mode: "fixed", value: 20 };
  assert.throws(() => projectServer(input, null), /Travel gap/);
});
