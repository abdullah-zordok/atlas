import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./fixture.mjs";
import { readBag, revised, suggest, quantity } from "../src/packing.ts";
import { due } from "../src/flow.ts";
import { agenda } from "../src/agenda.ts";
import { bagKey } from "../src/bagKey.ts";

test("city, traveler and daily counts are independent of actual spending", () => {
  const trip = fixture().trips[0],
    bag = suggest(trip);
  assert.deepEqual(bag.cities, ["paris", "dubai"]);
  assert.deepEqual(
    bag.items.map((x) => x.qty),
    [3, 2, 6, 6, 3, 3],
  );
  assert.equal(revised(bag, suggest(trip)), null);
  assert.deepEqual(trip, fixture().trips[0]);
  assert.notEqual(bagKey(trip.id), bagKey("another-trip"));
});

test("new duration, party and city preserve manual amounts, private items, progress and undo source", () => {
  const trip = fixture().trips[0],
    bag = suggest(trip);
  bag.items[2].done = true;
  Object.assign(bag.items[3], { manual: true, qty: 13 });
  bag.items.unshift({ name: "كاميرا", id: "custom-1", qty: 2, done: true });
  const saved = JSON.stringify(bag);
  trip.days.push({ ...trip.days[0], city: "rome" });
  trip.party = 4;
  const updated = revised(readBag(saved), suggest(trip));
  assert.deepEqual(
    updated.items.map((x) => x.qty),
    [2, 4, 3, 12, 13, 4, 4],
  );
  assert.deepEqual(
    updated.items.filter((x) => x.done).map((x) => x.id),
    ["custom-1", "shirts"],
  );
  assert.deepEqual(readBag(saved), bag);
  trip.days.length = 1;
  assert.deepEqual(
    revised(updated, suggest(trip)).items.map((x) => x.qty),
    [2, 4, 1, 4, 13, 4, 4],
  );
});

test("Arabic and Latin quantities, bounds and invalid storage", () => {
  assert.equal(quantity(" ١٥٠٠ "), 1500);
  assert.equal(quantity("۹۹۹۹"), 9999);
  for (const x of ["0", "٠", "1.5", "1e2", "-1", "10000", ""])
    assert.equal(quantity(x), null);
  const bag = suggest(fixture().trips[0]);
  bag.items.push(bag.items[0]);
  assert.throws(() => readBag(JSON.stringify(bag)));
  assert.throws(() => readBag("{"));
});

test("a linked task uses the same instant when reusing the localized agenda", () => {
  const trip = fixture().trips[0];
  trip.days[1].stops[0].prepId = "visit";
  const task = { trip: trip.id, link: "visit", before: 90 };
  assert.deepEqual(due(trip, task, agenda(trip, 1)), due(trip, task));
  trip.days[1].stops = [];
  assert.equal(due(trip, task, agenda(trip, 1)), undefined);
});
