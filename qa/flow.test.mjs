import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./fixture.mjs";
import { inspectDay, due } from "../src/flow.ts";
import { agenda, calendarFile } from "../src/agenda.ts";
import { snapshot } from "../src/snapshot.ts";
import { timing } from "../src/zones.ts";
import { conflicts } from "../src/route.ts";
export function sample() {
  const t = fixture().trips[0];
  t.transit = { mode: "fixed", value: 20 };
  t.days[0].stops.push(
    { place: 1, start: 570, duration: 60, price: 20 },
    { place: 2, start: 710, duration: 60, price: 12, fixed: true },
  );
  return t;
}
test("review distinguishes affected visit from overlap and travel", () => {
  const t = sample(),
    list = inspectDay(t, 0).filter((r) => r.reasons.length);
  assert.ok(conflicts(t, 0, 0));
  assert.equal(list.length, 1);
  assert.deepEqual(list[0].reasons, ["overlap", "travel"]);
  assert.equal(list[0].arrival.minutes, 620);
  assert.equal(list[0].late, 50);
  t.days[0].stops = [];
  assert.deepEqual(inspectDay(t, 0), []);
});
test("relative task follows its visit and orphan is explicit", () => {
  const x = fixture(),
    t = x.trips[0],
    a = { link: "private", text: "private", trip: t.id, before: 70 };
  t.days[0].stops[0].prepId = a.link;
  assert.equal(due(t, a).minutes, 470);
  t.days[0].stops[0].start += 15;
  assert.equal(due(t, a).minutes, 485);
  x.tasks = [a];
  assert.ok(!JSON.stringify(snapshot(x)).includes("private"));
  t.days[0].stops = [];
  assert.equal(due(t, a), undefined);
  assert.equal(
    due(t, { trip: t.id, date: "2026-03-29T02:15", zone: "Europe/Paris" }),
    undefined,
  );
});
test("Paris DST crossing to Dubai agrees with ICS", () => {
  const t = fixture().trips[0];
  t.date = "2026-03-28";
  const leg = timing(t, 1);
  assert.equal(leg.arrival.minutes, 480);
  assert.ok(calendarFile(agenda(t, 0), 0).includes("DTEND:20260329T040000Z"));
});

test("35 min preview does not change the fixed stop", () => {
  const t = sample(),
    before = JSON.stringify(t);
  const a = inspectDay(t, 0, 35);
  assert.equal(a[1].arrival.minutes, 655);
  assert.equal(a[2].late, 25);
  assert.equal(JSON.stringify(t), before);
});

import { propose, restore } from "../src/flow.ts";
import { balances } from "../src/ledger.ts";
test("compare defer / skip, keep protected visits, tasks and financial data, reject stale undo", () => {
  const t = sample();
  t.book.settlements = [
    { from: 1, to: 0, id: "sample", at: Date.now(), amount: 1000 },
  ];
  const choose = (m) => propose(t, [], 0, 0, 35, 1, m, 480, 1200);
  const { result, receipt } = choose("defer");
  const old = calendarFile(agenda(t, 0), 0, false, 0);
  assert.deepEqual(
    result.days[0].stops.map((r) => r.start),
    [575, 710, 790],
  );
  assert.equal(choose("skip").result.days[0].stops.length, 2);
  assert.equal(propose(t, [], 0, 0, 35, 1, "defer", 480, 800), undefined);
  assert.notEqual(calendarFile(agenda(result, 0), 0, false, 0), old);
  assert.equal(
    calendarFile(agenda(restore(result, receipt), 0), 0, false, 0),
    old,
  );
  assert.deepEqual(balances(t.book, 3), balances(result.book, 3));
  assert.deepEqual(t.book, result.book);
  result.days[0].stops[1].start++;
  assert.equal(restore(result, receipt), undefined);
  t.days[0].stops[1].prepId = "one";
  assert.equal(
    propose(t, [{ trip: t.id, link: "one" }], 0, 0, 35, 1, "skip", 480, 1200),
    undefined,
  );
});

import * as flow from "../src/flow.ts";
import { issues } from "../src/zones.ts";
import { section } from "../src/transit.ts";
import { repairPlan } from "../src/repair.ts";
const stop = (start, duration, fixed = false) => ({
  place: 0,
  start,
  duration,
  price: 0,
  fixed,
});
test("overnight Dubai departure before inbound arrival, no visits", () => {
  const t = fixture().trips[0];
  t.days[1].stops = [];
  t.days.push({
    ...t.days[1],
    city: "rome",
    transfer: { previous: true, start: 300, duration: 90, price: 0 },
  });
  assert.equal(issues(t, 2).transferConflict, true);
  assert.deepEqual(
    flow.transferAlerts(t).map((a) => a.i),
    [2],
  );
});
test("carry a previous-day visit across midnight into the fixed visit", () => {
  const t = fixture().trips[0];
  t.days[0].stops = [stop(1410, 120)];
  t.days[1] = { ...t.days[0], stops: [stop(30, 30), stop(90, 30, true)] };
  const rows = inspectDay(t, 1);
  assert.equal(rows[0].arrival.minutes, 90);
  assert.equal(rows[0].late, 60);
  assert.equal(rows[1].late, 30);
});
test("Paris fall-back uses smaller wall gap for transfers", () => {
  const t = sample();
  t.date = "2026-10-25";
  t.days = t.days.slice(0, 1);
  t.transit.value = 100;
  const s = (t.days[0].stops = [stop(60, 45), stop(180, 30, true)]);
  assert.equal(section(t, 0, ...s).short, 25);
  assert.equal(repairPlan(t, 0).state, "blocked");
  const b = inspectDay(t, 0)[1];
  assert.equal(b.margin, -25);
  assert.equal(b.late, 25);
  assert.ok(b.reasons.includes("travel"));
});
test("live 09:55 plus delay and skipping visit never starts before 10:30", () => {
  const t = fixture().trips[0],
    now = Date.parse("2026-07-10T07:55Z");
  t.days[0].stops = [stop(540, 60), stop(570, 30), stop(690, 30, true)];
  const { first } = flow.today(t, now);
  const plan = propose(t, [], 0, first, 35, 0, "skip", 480, 1200, now);
  assert.equal(plan.result.days[0].stops[0].start, 630);
  assert.equal(inspectDay(t, 0, 35, 0, now)[0].arrival.minutes, 630);
  assert.equal(
    propose(t, [], 0, first, 35, 0, "skip", 480, 1200, now - 86400000).result
      .days[0].stops[0].start,
    575,
  );
});
