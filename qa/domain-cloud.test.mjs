import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./fixture.mjs";
import { project } from "../server/domain.ts";
import { agenda, calendarFile } from "../src/agenda.ts";
import { snapshot } from "../src/snapshot.ts";

test("server derives trip, rows, UTC calendar and balanced ledger", () => {
  const input = fixture();
  const { state, tables } = project(input, null);
  assert.deepEqual(input, fixture());
  assert.deepEqual(
    Object.values(tables).map((rows) => rows.length),
    [2, 2, 1, 2, 2, 1, 3],
  );
  assert.equal(state.summary[0].planned, 745);
  assert.deepEqual(state.summary[0].netCents, [6666, -3333, -3333]);
  assert.deepEqual(snapshot(state), snapshot(input));
  assert.deepEqual(
    project(JSON.parse(JSON.stringify(state)), state).state,
    state,
  );
  const file = calendarFile(agenda(state.trips[0], 1), 1);
  assert.match(file, /DTSTART:20260710T210000Z\r\nDTEND:20260711T030000Z/);
  assert.match(file, /برج إيفل/);
});
test("settlements independent from actual spending, discard untrusted totals and private text", () => {
  const input = fixture(),
    t = input.trips[0];
  input.summary = [{ planned: -1 }];
  t.book.settlements = [{ id: "demo", from: 1, to: 0, amount: 1000, at: 1 }];
  t.name = t.days[0].label = t.book.entries[0].label = "PRIVATE";
  t.book.aliases = ["PRIVATE"];
  t.untrusted = "PRIVATE";
  const result = project(input, null);
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE/);
  assert.deepEqual(result.state.summary[0].netCents, [5666, -2333, -3333]);
  assert.equal(result.state.summary[0].spentCents, 10000);
});
test("reject invalid input, foreign references, overlaps, missing clock and incorrect shares", () => {
  for (const change of [
    (x) => x.trips.push(x.trips[0]),
    (x) => (x.active = "unknown"),
    (x) => (x.trips[0].days[0].stops[0].place = 99),
    (x) => x.trips[0].days[0].stops.push({ ...x.trips[0].days[0].stops[0] }),
    (x) => (x.trips[0].days[1].stops[0].start = 1),
    (x) => x.trips[0].book.entries[0].cents++,
    (x) => (x.trips[0].party = 2),
    (x) => {
      x.trips[0].date = "2026-03-29";
      x.trips[0].days[0].stops[0].start = 130;
    },
    (x) => (x.padding = "x".repeat(524288)),
    (x) =>
      (x.trips = Array.from({ length: 50 }, (_, i) => ({
        ...x.trips[0],
        id: i ? "demo-" + i : x.active,
        party: 50,
      }))),
  ]) {
    const x = fixture();
    change(x);
    assert.throws(() => project(x, null));
  }
  assert.throws(() => project({}, null));
});
